import { isDir, isFile } from './fsutil.js'

const help = "Usage: node dist/index.js [--collection path/to/directory/] [--single path/to/directory] [--library path/to/json] [--ytdl /path/to/yt-dlp] [--...]"

export interface ParsedArgs {
    collections_dirs: string[]
    single_dirs: string[]
    library_dirs: string[]
    ytdl_path: string | null
}

type Mode = 'none' | 'collection' | 'single' | 'library' | 'ytdl'

const OPTIONS: Record<string, Mode> = {
    '--collection': 'collection',
    '--single': 'single',
    '--library': 'library',
    '--ytdl': 'ytdl',
}

/** Parse `process.argv`. Returns undefined (after printing why) if arguments are invalid or missing. */
export const parseCli = (args: string[]): ParsedArgs | undefined => {
    let added = false
    const parsed_args: ParsedArgs = {
        collections_dirs: [],
        single_dirs: [],
        library_dirs: [],
        ytdl_path: null,
    }

    let mode: Mode = 'none'  // which kind of path is expected next
    for (const arg of args.slice(2)) {
        if (arg === '--help') {
            console.log(help)
            return
        }

        const option = OPTIONS[arg]
        if (option !== undefined) {
            mode = option
            continue
        }

        // argument is not a valid --option
        if (isDir(arg)) {  // argument is a path to a directory
            if (mode === 'collection') {
                parsed_args.collections_dirs.push(arg)
                added = true
            } else if (mode === 'single') {
                parsed_args.single_dirs.push(arg)
                added = true
            } else {
                console.log(`path not expected: ${arg} (specify --library, --collection, or --single first), aborting.`)
                return
            }
        } else if (isFile(arg)) {  // argument is a path to a file
            if (mode === 'library') {
                parsed_args.library_dirs.push(arg)
                added = true
            } else if (mode === 'ytdl') {
                parsed_args.ytdl_path = arg
                added = true
            }
        } else {  // argument is not a path
            console.log(`${arg} is not a valid argument or path, aborting.`)
            return
        }

        mode = 'none'
    }

    // Return directories if at least one is added
    if (added) {
        return parsed_args
    }
    console.log(help)
    return undefined
}
