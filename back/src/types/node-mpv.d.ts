// Minimal type declarations for the parts of node-mpv (2.0.0-beta.2) used by this project.
declare module 'node-mpv' {
    export interface MpvOptions {
        verbose?: boolean
        debug?: boolean
        audio_only?: boolean
        auto_restart?: boolean
        binary?: string | null
        socket?: string
        time_update?: number
    }

    /** Shape of errors rejected by node-mpv promises. */
    export interface MpvError {
        errcode: number
        verbose: string
        method: string
        arguments?: unknown[]
        errmessage?: string
        options?: Record<string, unknown>
    }

    export default class NodeMpv {
        constructor(options?: MpvOptions, mpvArgs?: string[])
        start(): Promise<void>
        quit(): Promise<void>
        isRunning(): boolean
        load(source: string, mode?: 'replace' | 'append' | 'append-play', options?: string[]): Promise<void>
        getProperty(property: string): Promise<any>
        setProperty(property: string, value: unknown): Promise<void>
        togglePause(): Promise<void>
        stop(): Promise<void>
        volume(volume: number): Promise<void>
        goToPosition(seconds: number): Promise<void>
        cycleSubtitles(): Promise<void>
        cycleAudioTracks(): Promise<void>
    }
}
