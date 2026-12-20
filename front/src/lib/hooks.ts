import { useEffect, useRef, useState } from 'react'

/** `value`, updated only once it has stopped changing for `ms` milliseconds. */
export const useDebounced = <T>(value: T, ms: number): T => {
    const [debounced, setDebounced] = useState(value)
    useEffect(() => {
        const timeout = setTimeout(() => setDebounced(value), ms)
        return () => clearTimeout(timeout)
    }, [value, ms])
    return debounced
}

interface LoadMoreOptions {
    hasNextPage: boolean
    isFetchingNextPage: boolean
    fetchNextPage: () => unknown
    /** How far below the viewport the sentinel starts loading the next page. */
    marginPx?: number
}

/**
 * Infinite scrolling: returns a ref for a sentinel element placed after the list. The next page is
 * fetched as soon as the sentinel comes within `marginPx` of the viewport, i.e. before the user
 * reaches the bottom.
 */
export const useLoadMore = ({ hasNextPage, isFetchingNextPage, fetchNextPage, marginPx = 1500 }: LoadMoreOptions) => {
    const sentinel = useRef<HTMLDivElement>(null)
    const fetchRef = useRef(fetchNextPage)
    fetchRef.current = fetchNextPage

    useEffect(() => {
        const element = sentinel.current
        if (element === null || !hasNextPage || isFetchingNextPage) return
        // Re-created after every fetch, so it fires again if the sentinel is still near the viewport
        const observer = new IntersectionObserver(
            entries => {if (entries.some(e => e.isIntersecting)) fetchRef.current()},
            { rootMargin: `0px 0px ${marginPx}px 0px` },
        )
        observer.observe(element)
        return () => observer.disconnect()
    }, [hasNextPage, isFetchingNextPage, marginPx])

    return sentinel
}
