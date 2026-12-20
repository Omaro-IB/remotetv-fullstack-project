import type { Collection, Item, LibraryEntry, Single } from './schemas.js'

/** Port the backend HTTP server listens on. */
export const API_PORT = 8945

/** Number of library entries per `GET /ls` page. */
export const LIBRARY_PAGE_SIZE = 100

/** An item as served by the API: its database id (used by `/load/:id` and `/image/item/:id`) plus its metadata. */
export type ApiItem = Item & { id: number }

/** A single as served by the API. `id` is used by `/image/...` routes; ids change on rescan. */
export type ApiSingle = Omit<Single, 'item'> & { id: number, item: ApiItem }

/** A collection as served by the API (same shape as the library format, plus ids). */
export type ApiCollection = Omit<Collection, 'items'> & { id: number, items: ApiItem[][] }

export type ApiLibraryEntry = ApiSingle | ApiCollection

/** Response of `GET /ls?page=N&q=text`. */
export interface LibraryPage {
    entries: ApiLibraryEntry[]
    /** Number of entries matching `q` across all pages. */
    total: number
    /** Page to request next, or null if this is the last page. */
    next_page: number | null
}

/** Media that is playing but not in the library (e.g. YouTube, or a file removed by a rescan). */
export interface ExternalMedia {
    name: string
    item: { path: string }
}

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
