import { createSchemas, type Collection, type Item, type Library, type Single } from '@remotetv/shared'
import fs from 'node:fs'
import path from 'node:path'
import { isFile } from './fsutil.js'

// Schemas that additionally check every referenced file exists on disk
const { librarySchema, collectionSchema, singleSchema } = createSchemas({ isFile })

const media_types = ['3d0', '3g2', '3gp', '4xm', '8svx', 'a64', 'aa', 'aac', 'aax', 'ac3', 'ace', 'acm', 'act', 'adf', 'adp', 'ads', 'adts', 'adx', 'aea', 'afc', 'aiff', 'aix', 'alac', 'alaw', 'alias_pix', 'alp', 'alsa', 'amr', 'amrnb', 'amrwb', 'amv', 'anm', 'apc', 'ape', 'apm', 'apng', 'aptx', 'asf', 'ast', 'au', 'av1', 'awb', 'avi', 'avif', 'avm2', 'avr', 'avs', 'avs2', 'avs3', 'bfi', 'bmv', 'boa', 'brender_pix', 'brstm', 'c93', 'caca', 'caf', 'cda', 'cdg', 'cdxl', 'crc', 'dfa', 'dsf', 'dss', 'dts', 'dv', 'dv4', 'dvd', 'dxa', 'dhav', 'cine', 'bfstm', 'bink', 'binka', 'dash', 'data', 'daud', 'derf', 'ea', 'eac3', 'epaf', 'f4v', 'f4p', 'flac', 'frm', 'fsb', 'flic', 'flv', 'f4a', 'f4b', 'f4v', 'f32be', 'f32le', 'f64be', 'f64le', 'fbdev', 'fifo', 'fifo_test', 'fits', 'gdv', 'gif', 'gifv', 'gsm', 'gxf', 'hca', 'hls', 'hnm', 'ico', 'idcin', 'idf', 'iec61883', 'iff', 'ifv', 'ipu', 'iss', 'iv8', 'ivf', 'ivs', 'ivr', 'imf', 'iklax', 'ipod', 'ircam', 'ismv', 'jv', 'kux', 'kvag', 'loas', 'latm', 'lvf', 'lxf', 'm4v', 'mkv', 'webm', 'mca', 'mgsts', 'mjpeg', 'mlp', 'mlv', 'mm', 'mmf', 'mods', 'moflex', 'mov', 'qt', 'm4a', 'm4b', '3g2', 'm2v', 'mp2', 'mp3', 'mp4', 'm4p', 'mpg', 'mpe', 'mpv', 'mpc', 'mpc8', 'mpeg', 'mpeg4', 'mpegts', 'mpeg1', 'mpeg2', 'mpjpeg', 'msf', 'msnwctcp', 'msp', 'mtaf', 'mtv', 'mulaw', 'musx', 'mv', 'mvi', 'mxf', 'mxf_d10', 'mxf_opatom', 'mxg', 'mogg', 'nmf', 'nc', 'nsp', 'nsv', 'null', 'nut', 'nuv', 'obu', 'oga', 'ogg', 'ogv', 'oma', 'opus', 'oss', 'paf', 'pmp', 'psp', 'pva', 'pvf', 'qcp', 'pulse', 'ra', 'rm', 'r3d', 'rl2', 'rm', 'raw', 'roq', 'rf64', 'rpl', 'rsd', 'rso', 'rtp', 's8', 'sap', 'sbc', 'sbg', 'scd', 'sdl', 'sdl2', 'sdp', 'sdr2', 'sds', 'sdx', 'ser', 'sga', 'shn', 'sln', 'smk', 'sol', 'svi', 'sox', 'spx', 'svag', 'svcd', 'svs', 'swf', 'tak', 'tee', 'thp', 'tmv', 'tta', 'tty', 'txd', 'ty', 'v210', 'v210x', 'vag', 'u16be', 'u16le', 'u24be', 'u24le', 'u32be', 'u32le', 'u8', 'vc1', 'vcd', 'vidc', 'v4l2', 'viv', 'vivo', 'vmd', 'vob', 'voc', 'vox', 'vpk', 'vqf', 'w64', 'wav', 'wc3', 'webm', 'wsaud', 'wsd', 'wsvqa', 'wtv', 'wv', 'wve', 'x11grab', 'xa', 'xbin', 'xbm_pipe', 'xmv', 'xv', 'xvag', 'wma', 'xwma', 'yop', 'mts', 'm2ts', 'ts', 'wmv', 'mng', 'drc', 'yuv', 'rm', 'rmvb']
const image_types = ['jpeg', 'jpg', 'png', 'webp', 'tiff', 'svg', 'xbm', 'ico']
const sub_types = ['srt', 'webvtt', 'vtt', 'lrc', 'lrc2', 'ass', 'scc']
const media_info_type = 'mediainfo'

/** Contents of a `.mediainfo` JSON file (all fields optional, untrusted). */
interface MediaInfo {
    text?: string
    episode_name?: string
    release?: number
    quality?: string
    language?: string
}

export interface ScanResult {
    library: Library
    warnings: string[]
    errors: string[]
}

const isHiddenName = (name: string) => name.startsWith('.')
const extOf = (p: string) => path.extname(p).toLowerCase().substring(1)

// Given list of extensions `[ext]` and directory `dir`, find (recursively) all files that have extension of one of `ext`
export const findFilesWithExtensions = (dir: string, extensions: string[], result: string[] = [], recurse = true): string[] => {
    for (const entry of fs.readdirSync(dir)) {
        const fullPath = path.join(dir, entry)
        const stats = fs.statSync(fullPath)

        // If it's a non-hidden directory, recurse if recurse is true
        if (stats.isDirectory() && !isHiddenName(entry) && recurse) {
            findFilesWithExtensions(fullPath, extensions, result)
        } else if (extensions.includes(extOf(entry))) {
            result.push(fullPath)
        }
    }
    return result
}

const parseRelease = (release: unknown): number | undefined => {
    if (release === undefined) return undefined
    const n = parseInt(String(release))
    return isNaN(n) ? undefined : n
}

const optString = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined)

/** Parse a .mediainfo JSON file, keeping only well-typed fields. Throws if the file is not valid JSON. */
const readMediaInfo = (file: string): MediaInfo => {
    const raw: unknown = JSON.parse(fs.readFileSync(file, 'utf8'))
    if (typeof raw !== 'object' || raw === null) return {}
    const r = raw as Record<string, unknown>
    const info: MediaInfo = {
        text: optString(r.text),
        episode_name: optString(r.episode_name),
        release: parseRelease(r.release),
        quality: optString(r.quality),
        language: optString(r.language),
    }
    // Drop absent fields so an empty file yields `{}` (used to decide on fallbacks)
    return Object.fromEntries(Object.entries(info).filter(([, v]) => v !== undefined)) as MediaInfo
}

// Find a sibling file `<media name>.<ext>` for one of `types`, otherwise search the media directory recursively
const findCompanion = (media_path: string, types: string[], kind: string, warning_label: string, warnings: string[]): string | undefined => {
    const media_directory = path.dirname(media_path)
    const media_path_no_ext = path.basename(media_path, path.extname(media_path))

    for (const t of types) {
        const candidate = path.join(media_directory, `${media_path_no_ext}.${t}`)
        if (fs.existsSync(candidate)) return candidate
    }

    const found = findFilesWithExtensions(media_directory, types)
    if (found.length > 1) warnings.push(`[${warning_label}]: ${media_path} ambiguous ${kind}, found ${found}`)
    return found[0]
}

// Given path to media file, return an Item object and any warnings
const getItemFromPath = (media_path: string, warning_label: string): [Item, string[]] => {
    const warnings: string[] = []

    const img_path = findCompanion(media_path, image_types, 'image', warning_label, warnings)
    const sub_path = findCompanion(media_path, sub_types, 'subtitle', warning_label, warnings)

    // Check for .mediainfo file of the same name
    const media_path_no_ext = path.basename(media_path, path.extname(media_path))
    const mediainfo_path = path.join(path.dirname(media_path), `${media_path_no_ext}.${media_info_type}`)
    let info: MediaInfo = {}
    if (fs.existsSync(mediainfo_path)) {
        try {
            info = readMediaInfo(mediainfo_path)
        } catch {
            warnings.push(`[${warning_label}]: ${mediainfo_path} failed to parse as JSON`)
        }
    }

    return [
        {
            path: media_path,
            img: img_path,
            sub: sub_path,
            text: info.text,
            episode_name: info.episode_name,
            release: info.release,
            quality: info.quality,
            language: info.language,
        },
        warnings,
    ]
}

// Helper that turns group directory names into labels (e.g. "s01" -> "Season 1")
const getGroupLabels = (groups: string[]) => groups.map(g => (/^s\d+$/.test(g) ? `Season ${parseInt(g.slice(1))}` : g))

// Scan one collection directory (`subDir`, named `name`), pushing the result into library/warnings/errors
const scanCollection = (subDir: string, name: string, { library, warnings, errors }: ScanResult) => {
    let mediaInSDir = false  // mediafiles in sub-directory?
    let SSDir = false  // there exist sub-sub-directories?
    let SSDir0 = false  // some sub-sub-directory recursively contains 0 media files?
    let SSDir1 = false  // some sub-sub-directory recursively contains exactly 1 media file?
    let SSDirN = false  // some sub-sub-directory contains > 1 media files?

    const SSDirsMediaFiles: string[][] = []  // media files in each sub-sub-directory
    const SDirMediaFiles: string[] = []  // media files in sub-directory
    const SSDirs: string[] = []  // names of sub-sub-directories containing media

    // 1) ANALYZE DIRECTORY STRUCTURE
    for (const subDirItem of fs.readdirSync(subDir)) {
        const itemS = path.join(subDir, subDirItem)
        const statsS = fs.statSync(itemS)

        if (statsS.isDirectory()) {  // sub-sub-directory
            SSDir = true
            const mediaFilesS = findFilesWithExtensions(itemS, media_types)  // recursive media files in sub-sub-directory
            if (mediaFilesS.length === 0) {SSDir0 = true}
            else {
                if (mediaFilesS.length === 1) {SSDir1 = true}
                else {SSDirN = true}
                SSDirsMediaFiles.push(mediaFilesS)
                SSDirs.push(subDirItem)
            }
        } else if (media_types.includes(extOf(itemS))) {  // sub-directory media file
            mediaInSDir = true
            SDirMediaFiles.push(itemS)
        }
    }

    // 2) HELPER: array of paths -> array of items
    const pathsToItems = (paths: string[]) => paths.map(p => {
        const [this_item, this_warnings] = getItemFromPath(p, `collection: ${subDir}`)
        warnings.push(...this_warnings)
        return this_item
    })
    const pathsToLabels = (paths: string[]) => paths.map(p => path.basename(p))

    // 3) GET GLOBAL INFO
    let global_info: MediaInfo = {}
    let global_img: string | undefined

    // Check for global.ext files
    const global_info_path = path.join(subDir, `global.${media_info_type}`)
    const global_img_paths = image_types
        .map(it => path.join(subDir, `global.${it}`))
        .filter(p => fs.existsSync(p))
    if (fs.existsSync(global_info_path)) {
        try {
            global_info = readMediaInfo(global_info_path)
        } catch {
            warnings.push(`[collection: ${subDir}]: failed to parse global.mediainfo as JSON`)
        }
    }
    if (global_img_paths.length > 0) {
        if (global_img_paths.length > 1) {warnings.push(`[collection: ${subDir}]: ambiguous global image file, found ${global_img_paths}`)}
        global_img = global_img_paths[0]
    }

    // If no global.image file, find any image files in sub-directory
    if (global_img === undefined) {
        const other_global_img_paths = findFilesWithExtensions(subDir, image_types, [], false)
        if (other_global_img_paths.length > 0) {
            if (mediaInSDir) {
                if (other_global_img_paths.length === 1) {global_img = other_global_img_paths[0]}
            } else {
                if (other_global_img_paths.length > 1) {warnings.push(`[collection: ${subDir}]: ambiguous global image file, found ${other_global_img_paths}`)}
                global_img = other_global_img_paths[0]
            }
        }
    }

    // If no global.mediainfo file, find any mediainfo files in sub-directory
    if (Object.keys(global_info).length === 0) {
        const other_global_info_paths = findFilesWithExtensions(subDir, [media_info_type], [], false)
        const first = other_global_info_paths[0]
        if (first !== undefined && (!mediaInSDir || other_global_info_paths.length === 1)) {
            if (!mediaInSDir && other_global_info_paths.length > 1) {
                warnings.push(`[collection: ${subDir}]: ambiguous global mediainfo file, found ${other_global_info_paths}`)
            }
            try {
                global_info = readMediaInfo(first)
            } catch {
                warnings.push(`[collection: ${subDir}]: failed to parse global.mediainfo file ${first} as JSON`)
            }
        }
    }

    // 4) GET EACH ITEM INFO
    const collectionItems: Item[][] = []
    const collectionItemLabels: string[][] = []
    let collectionGroupLabels: string[] | undefined

    if (mediaInSDir) {
        if (SSDirN || SSDir1) {  // all sub-directory files in group 0, sub-sub directory files in rest of groups
            collectionGroupLabels = [name, ...getGroupLabels(SSDirs)]
            collectionItems.push(pathsToItems(SDirMediaFiles))
            collectionItemLabels.push(pathsToLabels(SDirMediaFiles))
            for (const x of SSDirsMediaFiles) {
                collectionItems.push(pathsToItems(x))
                collectionItemLabels.push(pathsToLabels(x))
            }
        } else {  // all mediafiles are in sub-directory
            collectionGroupLabels = [name]
            collectionItems.push(pathsToItems(SDirMediaFiles))
            collectionItemLabels.push(pathsToLabels(SDirMediaFiles))
        }
    } else if (SSDirN) {  // sub-sub directory files for each group
        collectionGroupLabels = getGroupLabels(SSDirs)
        for (const x of SSDirsMediaFiles) {
            collectionItems.push(pathsToItems(x))
            collectionItemLabels.push(pathsToLabels(x))
        }
    } else if (SSDir1) {  // sub-sub directory files as group 0
        collectionItems.push(SSDirsMediaFiles.flatMap(pathsToItems))
        collectionItemLabels.push(SSDirsMediaFiles.flatMap(pathsToLabels))
        collectionGroupLabels = [name]
    } else if (!SSDir || SSDir0) {  // no compatible media files, push error
        errors.push(`[collection: ${subDir}]: no compatible media found in this directory (error code 4)`)
    }

    // 5) CONSTRUCT COLLECTION AND ADD TO LIBRARY
    if (collectionGroupLabels !== undefined) {
        const this_collection: Collection = {
            name,
            items: collectionItems,
            group_labels: collectionGroupLabels,
            item_labels: collectionItemLabels,
            global_img,
            global_text: global_info.text,
            global_release: global_info.release,
            global_quality: global_info.quality,
            global_language: global_info.language,
        }

        if (collectionSchema.safeParse(this_collection).success) {library.push(this_collection)}
        else {errors.push(`[collection ${subDir}]: error creating collection object from this directory (error code 5)`)}
    }
}

export const createLibrary = (collection_dirs: string[], single_dirs: string[], library_dirs: string[]): ScanResult => {
    const result: ScanResult = { library: [], warnings: [], errors: [] }
    const { library, warnings, errors } = result

    // Manual JSON files
    for (const file of library_dirs) {
        let parsed: unknown
        try {
            parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
        } catch {
            errors.push(`[library ${file}]: failed to parse as JSON (error code 2)`)
            continue
        }
        const lib = librarySchema.safeParse(parsed)
        if (lib.success) {library.push(...lib.data)}
        else {errors.push(`[library ${file}]: not formatted in correct library JSON format (error code 1)`)}
    }

    // Scanning collections: sub-directories = collections, sub-sub-directories = groups
    for (const dir of collection_dirs) {
        for (const entry of fs.readdirSync(dir)) {
            const subDir = path.join(dir, entry)
            if (fs.statSync(subDir).isDirectory() && !isHiddenName(entry)) {
                scanCollection(subDir, entry, result)
            }
        }
    }

    // Scanning singles
    for (const dir of single_dirs) {
        for (const media_path of findFilesWithExtensions(dir, media_types)) {
            const [this_item, this_warnings] = getItemFromPath(media_path, `single: ${dir}`)
            const this_single: Single = { name: path.basename(media_path), item: this_item }

            if (singleSchema.safeParse(this_single).success) {library.push(this_single); warnings.push(...this_warnings)}
            else {errors.push(`[single ${dir}]: error creating single object from this media file (error code 6)`)}
        }
    }

    return result
}
