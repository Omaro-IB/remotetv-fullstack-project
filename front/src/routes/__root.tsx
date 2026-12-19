import type { QueryClient } from '@tanstack/react-query'
import { createRootRouteWithContext, Outlet } from '@tanstack/react-router'
import ErrorBar from '../components/ErrorBar'
import Navbar from '../components/Navbar'
import { useUi } from '../lib/ui'
import HomePage from '../pages/HomePage'

export interface RouterContext {
    queryClient: QueryClient
}

// Shared page chrome: background, navbar, and error bar around the current page
const RootLayout = ({ children }: { children: React.ReactNode }) => {
    const { dark } = useUi()
    return (
        <div className={dark ? "bg-dark-surface h-fit min-h-screen w-full absolute top-0 left-0" : "bg-surface h-fit min-h-screen w-full absolute top-0 left-0"}>
            <Navbar/>
            <ErrorBar/>
            {children}
        </div>
    )
}

export const Route = createRootRouteWithContext<RouterContext>()({
    component: () => <RootLayout><Outlet/></RootLayout>,
    // Unknown paths show the remote
    notFoundComponent: HomePage,
})
