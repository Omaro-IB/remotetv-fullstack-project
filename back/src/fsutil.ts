import fs from 'node:fs'
import path from 'node:path'

/** True if `p` exists and is a directory. */
export const isDir = (p: string): boolean => {
    try {
        return fs.statSync(p).isDirectory()
    } catch {
        return false
    }
}

/** True if `p` exists and is a regular file. */
export const isFile = (p: string): boolean => {
    try {
        return fs.statSync(p).isFile()
    } catch {
        return false
    }
}

export interface DirEntry {
    name: string
    /** Is a directory (following symlinks, like fs.statSync). */
    isDir: boolean
    /** Is a regular file (following symlinks, like fs.statSync). */
    isFile: boolean
}

interface Listing {
    entries: DirEntry[]
    byName: Map<string, DirEntry>
}

/**
 * Directory listings memoized for one library scan, so each directory is read from disk once and
 * later lookups ("does `dir/name` exist?", "is it a file?") need no further system calls.
 * Symlinks are resolved; broken symlinks are left out, as fs.existsSync would report them missing.
 */
export class DirCache {
    private readonly listings = new Map<string, Listing>()

    private read(dir: string): Listing {
        const key = path.resolve(dir)
        const cached = this.listings.get(key)
        if (cached !== undefined) return cached

        const listing: Listing = { entries: [], byName: new Map() }
        for (const dirent of fs.readdirSync(dir, { withFileTypes: true })) {
            let isDir = dirent.isDirectory()
            let isFile = dirent.isFile()
            if (dirent.isSymbolicLink()) {
                try {
                    const stats = fs.statSync(path.join(dir, dirent.name))
                    isDir = stats.isDirectory()
                    isFile = stats.isFile()
                } catch {
                    continue  // broken symlink
                }
            }
            const entry: DirEntry = { name: dirent.name, isDir, isFile }
            listing.entries.push(entry)
            listing.byName.set(entry.name, entry)
        }
        this.listings.set(key, listing)
        return listing
    }

    /** Entries of `dir`, in readdir order. Throws if `dir` cannot be read. */
    list(dir: string): DirEntry[] {
        return this.read(dir).entries
    }

    /** The entry named `name` in `dir`, or undefined if there is none (or `dir` cannot be read). */
    get(dir: string, name: string): DirEntry | undefined {
        try {
            return this.read(dir).byName.get(name)
        } catch {
            return undefined
        }
    }

    /** True if `p` is a regular file, judged from its directory's listing. */
    isFile(p: string): boolean {
        return this.get(path.dirname(p), path.basename(p))?.isFile === true
    }
}
