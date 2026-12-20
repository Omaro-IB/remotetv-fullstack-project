import type { LibraryPage, ScanStatus, Status } from '@remotetv/shared/client'
import { infiniteQueryOptions, keepPreviousData, queryOptions } from '@tanstack/react-query'
import { getJson, getCommand, isApiError } from './client'

export const queryKeys = {
    library: ['library'] as const,
    status: ['status'] as const,
    scanStatus: ['scanstatus'] as const,
    youtubeAvailable: ['youtubeAvailable'] as const,
}

/** Library entries matching `q`, fetched one page (LIBRARY_PAGE_SIZE entries) at a time. */
export const libraryQuery = (q: string) => infiniteQueryOptions({
    queryKey: [...queryKeys.library, q] as const,
    queryFn: ({ pageParam }) => getJson<LibraryPage>(`/ls?page=${pageParam}&q=${encodeURIComponent(q)}`),
    initialPageParam: 0,
    getNextPageParam: (lastPage: LibraryPage) => lastPage.next_page ?? undefined,
    // Keep showing the previous search's results while a new search loads
    placeholderData: keepPreviousData,
    // Only changes on rescan (which invalidates it); avoids refetching on every visit/preload
    staleTime: 60_000,
})

export const statusQuery = queryOptions({
    queryKey: queryKeys.status,
    queryFn: () => getJson<Status>('/status'),
    // Poll so changes made from other devices show up
    refetchInterval: 60_000,
    retry: 1,
})

export const scanStatusQuery = queryOptions({
    queryKey: queryKeys.scanStatus,
    queryFn: () => getJson<ScanStatus>('/scanstatus'),
    staleTime: 60_000,
})

/** Whether the backend was started with --ytdl, probed via GET /ytdl/0. */
export const youtubeAvailableQuery = queryOptions({
    queryKey: queryKeys.youtubeAvailable,
    queryFn: async () => {
        try {
            await getCommand('/ytdl/0')
            return true
        } catch (error) {
            if (isApiError(error, 404)) return false  // 404 means no yt-dl available
            if (isApiError(error, 400)) return true  // 400 means yt-dl is available but video ID of 0 is invalid
            throw error
        }
    },
    staleTime: Infinity,
})
