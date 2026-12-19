import { createFileRoute } from '@tanstack/react-router'
import { statusQuery } from '../api/queries'
import HomePage from '../pages/HomePage'

export const Route = createFileRoute('/')({
    loader: ({ context }) => void context.queryClient.prefetchQuery(statusQuery),
    component: HomePage,
})
