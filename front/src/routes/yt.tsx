import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { youtubeAvailableQuery } from '../api/queries'
import { useUi } from '../lib/ui'
import YouTubePage from '../pages/YouTubePage'

const YouTubeRoute = () => {
    const { dark } = useUi()
    const { data: available, isPending } = useQuery(youtubeAvailableQuery)
    if (isPending) return null
    if (available) return <YouTubePage/>
    return (
        <div className={dark ? "bg-dark-surface text-dark-surface-on w-full h-full" : "bg-surface text-surface-on w-full h-full"}>
            YouTube is unavailable due to missing yt-dl configuration.
        </div>
    )
}

export const Route = createFileRoute('/yt')({
    loader: ({ context }) => void context.queryClient.prefetchQuery(youtubeAvailableQuery),
    component: YouTubeRoute,
})
