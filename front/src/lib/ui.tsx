import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

interface UiContextValue {
    dark: boolean
    toggleDark: () => void
    /** Current error message ("" when none). */
    errorMessage: string
    /** Show an error message for `time` ms, or until replaced if `time` is -1. */
    displayMessage: (msg: string, time: number) => void
}

const UiContext = createContext<UiContextValue | null>(null)

const darkQuery = typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null

export const UiProvider = ({ children }: { children: ReactNode }) => {
    // Start from the device's color scheme; the navbar toggle can still override it
    const [dark, setDark] = useState(() => darkQuery?.matches ?? false)
    const [errorMessage, setErrorMessage] = useState('')
    const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

    const toggleDark = useCallback(() => setDark(d => !d), [])
    const displayMessage = useCallback((msg: string, time: number) => {
        clearTimeout(timer.current)
        setErrorMessage(msg)
        if (time !== -1) timer.current = setTimeout(() => setErrorMessage(''), time)
    }, [])
    useEffect(() => () => clearTimeout(timer.current), [])

    // Follow the device when its color scheme changes while the page is open
    useEffect(() => {
        if (darkQuery === null) return
        const onChange = (e: MediaQueryListEvent) => setDark(e.matches)
        darkQuery.addEventListener('change', onChange)
        return () => darkQuery.removeEventListener('change', onChange)
    }, [])

    const value = useMemo(() => ({ dark, toggleDark, errorMessage, displayMessage }), [dark, toggleDark, errorMessage, displayMessage])
    return <UiContext.Provider value={value}>{children}</UiContext.Provider>
}

export const useUi = (): UiContextValue => {
    const ctx = useContext(UiContext)
    if (ctx === null) throw new Error('useUi must be used within <UiProvider>')
    return ctx
}

/** Show a sticky error message whenever `isError` becomes true. */
export const useErrorMessage = (isError: boolean, message: string) => {
    const { displayMessage } = useUi()
    useEffect(() => {
        if (isError) displayMessage(message, -1)
    }, [isError, message, displayMessage])
}
