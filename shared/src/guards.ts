import type { Collection, LibraryEntry } from './schemas.js'

export const isCollection = (entry: LibraryEntry): entry is Collection => 'items' in entry
