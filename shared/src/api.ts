import type { LibraryEntry } from './schemas.js'

/** Port the backend HTTP server listens on. */
export const API_PORT = 8945

/** Response of `GET /status` when nothing is loaded in MPV (or MPV is not running). */
export interface IdleStatus {
    playing: false
}

/** Response of `GET /status` while a media is loaded. */
export interface PlayingStatus {
    /**
     * The library entry that is playing. For media not in the library (e.g. YouTube) this is
     * a synthetic Single whose `item` only has a `path`.
     */
    playing: LibraryEntry
    /** Index of `playing` in the library (absent for media not in the library). */
    id?: number
    /** Group index within a collection. */
    group?: number
    /** Item index within the group. */
    item?: number
    resumed: boolean
    time: number
    endTime: number
    volume: number
    subsavailable: boolean
    multipleaudios: boolean
}

export type Status = IdleStatus | PlayingStatus

export const isPlaying = (status: Status): status is PlayingStatus => status.playing !== false

/** Response of `GET /scanstatus`. */
export interface ScanStatus {
    warnings: string[]
    errors: string[]
}
