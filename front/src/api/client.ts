import { API_PORT } from '@remotetv/shared/client'

// Assumes backend is hosted on the same machine as the frontend
export const baseUrl = `${window.location.protocol}//${window.location.hostname}:${API_PORT}`

/** Non-2xx response from the backend. */
export class ApiError extends Error {
    constructor(readonly status: number, message: string) {
        super(message)
        this.name = 'ApiError'
    }
}

export const isApiError = (error: unknown, status?: number): error is ApiError =>
    error instanceof ApiError && (status === undefined || error.status === status)

const request = async (path: string): Promise<Response> => {
    const response = await fetch(`${baseUrl}${path}`)
    if (!response.ok) throw new ApiError(response.status, await response.text())
    return response
}

/** GET a JSON endpoint. */
export const getJson = async <T>(path: string): Promise<T> => (await request(path)).json() as Promise<T>

/** GET a command endpoint whose (text) body is ignored. */
export const getCommand = async (path: string): Promise<void> => {
    await request(path)
}

/** URL of a single's image / collection's global image (one index), or of a collection item's image (three). */
export const getImgUrl = (i0: number, i1?: number, i2?: number) =>
    i1 === undefined || i2 === undefined ? `${baseUrl}/image/${i0}` : `${baseUrl}/image/${i0}/${i1}/${i2}`

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

/** Run a load command; if MPV is not running (401), start it via /init and retry once a second later. */
export const loadWithInit = async (path: string): Promise<void> => {
    try {
        await getCommand(path)
    } catch (error) {
        if (!isApiError(error, 401)) throw error
        getCommand('/init').catch(() => {})
        await sleep(1000)
        await getCommand(path)
    }
}

/** Extract a YouTube video ID from a URL or bare ID; undefined if invalid. */
export const parseYouTubeId = (input: string): string | undefined => {
    if (/^[a-zA-Z0-9_-]{11}$/.test(input)) return input
    const match = input.match(/(?:https?:\/\/)?(?:www\.)?(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/)
    return match?.[1]
}
