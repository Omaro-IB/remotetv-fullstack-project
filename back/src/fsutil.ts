import fs from 'node:fs'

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
