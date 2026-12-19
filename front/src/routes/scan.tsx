import { createFileRoute } from '@tanstack/react-router'
import { scanStatusQuery } from '../api/queries'
import ScanPage from '../pages/ScanPage'

export const Route = createFileRoute('/scan')({
    loader: ({ context }) => void context.queryClient.prefetchQuery(scanStatusQuery),
    component: ScanPage,
})
