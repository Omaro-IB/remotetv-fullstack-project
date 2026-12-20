import { isPlaying, type PlayingStatus, type ScanStatus, type Status } from '@remotetv/shared/client'
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useUi } from '../lib/ui'
import { getCommand, getJson, loadWithInit, parseYouTubeId } from './client'
import { queryKeys, statusQuery } from './queries'

const ERROR_MS = 2000

/** Optimistically patch the cached status while something is playing. */
const patchStatus = (queryClient: QueryClient, patch: Partial<PlayingStatus>) => {
    queryClient.setQueryData<Status>(queryKeys.status, old => (old && isPlaying(old) ? { ...old, ...patch } : old))
}

/** Refresh the status shortly after loading media, giving MPV time to open the file. */
const refreshStatusSoon = (queryClient: QueryClient) => {
    setTimeout(() => void queryClient.invalidateQueries({ queryKey: queryKeys.status }), 500)
}

/** Fetch a fresh status (used before relative commands so they act on MPV's real position). */
const freshStatus = (queryClient: QueryClient) => queryClient.fetchQuery({ ...statusQuery, staleTime: 0 })

/** Play an item (a single's item or an item in a collection) by its item id. */
export const usePlayById = () => {
    const queryClient = useQueryClient()
    const { displayMessage } = useUi()
    return useMutation({
        mutationFn: (itemId: number) => loadWithInit(`/load/${itemId}`),
        onSuccess: () => refreshStatusSoon(queryClient),
        onError: () => displayMessage('Error playing this media', ERROR_MS),
    })
}

export const usePlayYouTube = () => {
    const queryClient = useQueryClient()
    const { displayMessage } = useUi()
    return useMutation({
        mutationFn: async (input: string) => {
            const videoId = parseYouTubeId(input)
            if (videoId === undefined) throw new Error('Invalid YouTube URL or video ID')
            await loadWithInit(`/ytdl/${videoId}`)
        },
        onSuccess: () => refreshStatusSoon(queryClient),
        onError: () => displayMessage('Error playing YouTube video', ERROR_MS),
    })
}

export const usePlayPause = () => {
    const queryClient = useQueryClient()
    const { displayMessage } = useUi()
    return useMutation({
        mutationFn: async () => {
            const status = await freshStatus(queryClient)
            await getCommand('/playpause')
            return isPlaying(status) ? !status.resumed : false
        },
        onSuccess: resumed => patchStatus(queryClient, { resumed }),
        onError: () => displayMessage('Error playing/pausing', ERROR_MS),
    })
}

export const useStop = () => {
    const queryClient = useQueryClient()
    const { displayMessage } = useUi()
    return useMutation({
        mutationFn: () => getCommand('/stop'),
        onSuccess: () => queryClient.setQueryData<Status>(queryKeys.status, { playing: false }),
        onError: () => displayMessage('Error stopping', ERROR_MS),
    })
}

export const useSeek = () => {
    const queryClient = useQueryClient()
    const { displayMessage } = useUi()
    return useMutation({
        mutationFn: async (time: number) => {
            await getCommand(`/timestamp/${time}`)
            return time
        },
        onSuccess: time => patchStatus(queryClient, { time }),
        onError: () => displayMessage('Error changing timestamp', ERROR_MS),
    })
}

/** Skip forwards (positive) or backwards (negative) by `seconds`, relative to MPV's current position. */
export const useSkip = () => {
    const queryClient = useQueryClient()
    const { displayMessage } = useUi()
    return useMutation({
        mutationFn: async (seconds: number) => {
            const status = await freshStatus(queryClient)
            if (!isPlaying(status)) throw new Error('Nothing is playing')
            const time = Math.min(status.endTime, Math.max(0, status.time + seconds))
            await getCommand(`/timestamp/${time}`)
            return time
        },
        onSuccess: time => patchStatus(queryClient, { time }),
        onError: (_, seconds) => displayMessage(seconds >= 0 ? 'Error skipping forward' : 'Error skipping back', ERROR_MS),
    })
}

export const useVolume = () => {
    const queryClient = useQueryClient()
    const { displayMessage } = useUi()
    return useMutation({
        mutationFn: async (volume: number) => {
            await getCommand(`/volume/${volume}`)
            return volume
        },
        onSuccess: volume => patchStatus(queryClient, { volume }),
        onError: () => displayMessage('Error changing volume', ERROR_MS),
    })
}

export const useToggleSub = () => {
    const { displayMessage } = useUi()
    return useMutation({
        mutationFn: () => getCommand('/togglesub'),
        onError: () => displayMessage('Error toggling sub', ERROR_MS),
    })
}

export const useCycleAudio = () => {
    const { displayMessage } = useUi()
    return useMutation({
        mutationFn: () => getCommand('/cycleaudio'),
        onError: () => displayMessage('Error cycling audio', ERROR_MS),
    })
}

export const useRescan = () => {
    const queryClient = useQueryClient()
    const { displayMessage } = useUi()
    return useMutation({
        // /rescan responds with the new scan status; ids are reassigned, so every library page is refetched
        mutationFn: () => getJson<ScanStatus>('/rescan'),
        onSuccess: scanStatus => {
            queryClient.setQueryData(queryKeys.scanStatus, scanStatus)
            return Promise.all([
                queryClient.invalidateQueries({ queryKey: queryKeys.library }),
                queryClient.invalidateQueries({ queryKey: queryKeys.status }),
            ])
        },
        onError: error => {
            console.log(error)
            displayMessage('Error rescaning', -1)
        },
    })
}
