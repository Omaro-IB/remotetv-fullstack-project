import type { ApiCollection, ApiLibraryEntry, ExternalMedia } from './api.js'
import type { Collection, LibraryEntry } from './schemas.js'

export function isCollection(entry: ApiLibraryEntry | ExternalMedia): entry is ApiCollection
export function isCollection(entry: LibraryEntry): entry is Collection
export function isCollection(entry: LibraryEntry | ApiLibraryEntry | ExternalMedia): boolean {
    return 'items' in entry
}

/** Whether a playing entry comes from the library (has an id), as opposed to external media like YouTube. */
export const isLibraryEntry = (entry: ApiLibraryEntry | ExternalMedia): entry is ApiLibraryEntry => 'id' in entry
