import { createFileRoute } from '@tanstack/react-router'
import { libraryQuery } from '../api/queries'
import LibraryPage from '../pages/LibraryPage'

export const Route = createFileRoute('/library')({
    loader: ({ context }) => void context.queryClient.prefetchInfiniteQuery(libraryQuery('')),
    component: LibraryPage,
})
