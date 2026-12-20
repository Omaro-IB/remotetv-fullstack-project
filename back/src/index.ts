import { API_PORT, type ScanStatus } from '@remotetv/shared'
import cors from 'cors'
import express, { type Request, type Response } from 'express'
import mpvAPI from 'node-mpv'
import fs from 'node:fs'
import http from 'node:http'
import pathlib from 'node:path'
import { parseCli } from './cli.js'
import { LibraryDb } from './db.js'
import { createLibrary } from './librarylib.js'
import { getStatus as queryStatus, mpvErrcode } from './mpv.js'

// BEGIN: App initialization
const parsed_args = parseCli(process.argv)
if (parsed_args === undefined) {  // invalid or missing CLI arguments
    process.exit()
}
const args = parsed_args
const db = new LibraryDb()
let scanStatus: ScanStatus = { warnings: [], errors: [] }

/** Scan the library directories/files into the database, keeping only the scanner's warnings and errors in memory. */
const rescan = () => {
    const { library, warnings, errors } = createLibrary(args.collections_dirs, args.single_dirs, args.library_dirs)
    db.replaceLibrary(library)
    scanStatus = { warnings, errors }
}
rescan()

const mpv_args = ['--fullscreen']
if (args.ytdl_path !== null) {
    mpv_args.push(`--script-opts=ytdl_hook-ytdl_path=${args.ytdl_path}`)
    mpv_args.push('--ytdl=yes')
    mpv_args.push('--ytdl-format=bestvideo[height<=?720][fps<=?30][vcodec!=?vp9]+bestaudio/best')  // use 720p 30fps
}
const mpv = new mpvAPI({ verbose: true }, mpv_args)
const app = express()
app.use(express.json())
app.use(cors())
app.disable('etag')
// END: App initialization

// BEGIN: Helpers
const getStatus = () => queryStatus(mpv, path => db.findPlayingByPath(path), args.ytdl_path !== null)

const logError = (route: string, error: unknown) => {
    console.log(`[remotetv]: ${route} error log:`)
    console.log(error)
}

/** Parse a non-negative integer route parameter; undefined if invalid. */
const toIndex = (value: string | undefined): number | undefined => {
    if (value === undefined || !/^\d+$/.test(value)) return undefined
    return Number(value)
}

/** Parse a (possibly fractional) non-negative number route parameter; undefined if invalid. */
const toNumber = (value: string | undefined): number | undefined => {
    if (value === undefined || value.trim() === '') return undefined
    const n = Number(value)
    return Number.isFinite(n) && n >= 0 ? n : undefined
}

/** Codes raised when the client goes away mid-transfer (e.g. the browser cancels an image load); nothing to report. */
const CLIENT_GONE = new Set(['ECONNABORTED', 'ECONNRESET', 'EPIPE'])

const sendImage = (res: Response, route: string, img: string) => {
    res.status(200).sendFile(img, {}, err => {
        if (!err) return
        const code = (err as NodeJS.ErrnoException).code
        if (code !== undefined && CLIENT_GONE.has(code)) return
        logError(route, err)
        // With a callback, Express leaves the response to us: end it so the request doesn't hang
        if (!res.headersSent) res.status(code === 'ENOENT' ? 404 : 500).send('Could not read image file')
        else res.end()
    })
}

/** Run an MPV command only if something is playing, replying with the given messages. */
const whilePlaying = (route: string, action: () => Promise<void>, ok: string, fail: string) => (_req: Request, res: Response) => {
    getStatus().then(status => {
        if (status.playing === false) {res.status(402).send('No file is playing'); return}
        action()
            .then(() => {res.status(200).send(ok)})
            .catch((error: unknown) => {logError(route, error); res.status(500).send(fail)})
    })
}

// Copy an item's subtitle file next to its media file (with the media's base name) so MPV picks it up
const prepareSubtitles = (path: string, sub: string) => {
    const sub_new = pathlib.join(pathlib.dirname(path), pathlib.basename(path, pathlib.extname(path)) + pathlib.extname(sub))
    if (fs.existsSync(sub_new)) {
        console.log(`[remotetv]: Using subtitle file ${sub_new}`)
    } else {
        fs.copyFile(sub, sub_new, err => {
            if (err) {console.log('[remotetv]: error log moving subtitle file'); console.log(err)}
            else {console.log(`[remotetv]: ${sub} copied to ${sub_new}`)}
        })
    }
}
// END: Helpers


// BEGIN: Endpoints for info
// Initialize MPV
app.get('/init', (_req, res) => {
    mpv.start()
        .then(() => {res.status(200).send('Successfully started MPV')})
        .catch((error: unknown) => {
            if (mpvErrcode(error) === 6) {res.status(400).send('Error starting MPV; MPV is already running')}
            else {logError('/init/', error); res.status(500).send('Error starting MPV; See logs for more details')}
        })
})

// List library, one page at a time: GET /ls?page=N&q=search
app.get('/ls/', (req, res) => {
    const { page: pageParam, q } = req.query
    const page = pageParam === undefined ? 0 : toIndex(typeof pageParam === 'string' ? pageParam : undefined)
    if (page === undefined) {res.status(400).send('page must be a non-negative integer'); return}
    if (q !== undefined && typeof q !== 'string') {res.status(400).send('q must be a single string'); return}
    res.status(200).json(db.getLibraryPage(page, q ?? ''))
})

// Rescan
app.get('/rescan/', (_req, res) => {
    rescan()
    res.status(200).json(scanStatus)
})

// Get scanner errors and warnings
app.get('/scanstatus', (_req, res) => {
    res.status(200).json(scanStatus)
})

// Get current playing status
app.get('/status', (_req, res) => {
    getStatus()
        .then(status => {res.status(200).json(status)})
        .catch((error: unknown) => {logError('/status/', error); res.status(500).send('Error getting status; see logs for more details')})
})

// Get image of an item (a single's item or an item in a collection)
app.get('/image/item/:id', (req, res) => {
    const id = toIndex(req.params.id)
    const item = id === undefined ? undefined : db.getItem(id)
    if (item === undefined) {res.status(400).send(`invalid item id ${req.params.id}`); return}
    if (item.img === undefined) {res.status(404).send('No image found for this item'); return}
    sendImage(res, `/image/item/${id}`, item.img)
})

// Get global image of a collection
app.get('/image/collection/:id', (req, res) => {
    const id = toIndex(req.params.id)
    const collection = id === undefined ? { found: false } : db.getCollectionImg(id)
    if (!collection.found) {res.status(400).send(`invalid collection id ${req.params.id}`); return}
    if (collection.img === undefined) {res.status(404).send('No image found for this collection'); return}
    sendImage(res, `/image/collection/${id}`, collection.img)
})
// END: Endpoints for info


// BEGIN: Endpoints for controls
// Load a media by item id (a single's item or an item in a collection)
app.get('/load/:id', (req, res) => {
    const { id } = req.params
    const itemId = toIndex(id)
    const item = itemId === undefined ? undefined : db.getItem(itemId)
    if (item === undefined) {res.status(400).send(`${id} is not a valid item id`); return}

    const { path, sub } = item
    if (sub !== undefined) prepareSubtitles(path, sub)

    mpv.load(path)
        .then(() => {res.status(200).send(`Successfully loaded id /${id}`)})
        .catch((error: unknown) => {
            const code = mpvErrcode(error)
            if (code === 8) {res.status(401).send('MPV is not running, make sure to GET /init first')}
            else if (code === 0) {res.status(404).send(`Path ${path} not found`)}
            else {logError(`/load/${id}`, error); res.status(500).send('error loading; see logs for more details')}
        })
})

// Toggle subtitles
app.get('/togglesub', whilePlaying('/togglesub/', () => mpv.cycleSubtitles(),
    'Successfully toggled subtitles', 'Error toggling subtitles; see logs for more details'))

// Cycle audio source
app.get('/cycleaudio', whilePlaying('/cycleaudio/', () => mpv.cycleAudioTracks(),
    'Successfully cycled audio', 'Error cycling audio; see logs for more details'))

// Play/pause
app.get('/playpause', whilePlaying('/playpause/', () => mpv.togglePause(),
    'Successfully toggled play/pause', 'Error toggling play/pause; see logs for more details'))

// Stop
app.get('/stop', whilePlaying('/stop/', () => mpv.stop(),
    'Successfully stopped', 'Error stopping; see logs for more details'))

// Set volume
app.get('/volume/:volume', (req, res) => {
    const volume = toNumber(req.params.volume)
    if (volume === undefined) {res.status(400).send('volume must be a positive integer'); return}

    mpv.volume(volume)
        .then(() => {res.status(200).send('Successfully set volume')})
        .catch((error: unknown) => {logError(`/volume/${volume}`, error); res.status(500).send('Error setting volume; see logs for more details (did you GET /init?)')})
})

// Set timestamp
app.get('/timestamp/:timestamp', (req, res) => {
    const timestamp = toNumber(req.params.timestamp)
    if (timestamp === undefined) {res.status(400).send('timestamp must be a positive integer'); return}
    whilePlaying(`/timestamp/${timestamp}`, () => mpv.goToPosition(timestamp),
        'Successfully set timestamp', 'Error setting timestamp, see logs for more details')(req, res)
})

// YouTube
app.get('/ytdl/:vidcode', (req, res) => {
    const { vidcode } = req.params
    if (args.ytdl_path === null) {  // YouTube is unavailable
        res.status(404).send('YouTube is not available (no --ytdl [path] option specified)')
        return
    }
    if (!/[a-zA-Z0-9_-]{11}/.test(vidcode)) {
        res.status(400).send('video code must be a valid YouTube video code')
        return
    }

    mpv.load(`https://www.youtube.com/watch?v=${vidcode}`)
        .then(() => {res.status(200).send(`Successfully loaded video /${vidcode}`)})
        .catch((error: unknown) => {
            if (mpvErrcode(error) === 8) {res.status(401).send('MPV is not running, make sure to GET /init first')}
            else {logError(`/ytdl/${vidcode}`, error); res.status(500).send('error loading; see logs for more details')}
        })
})
// END: Endpoints for controls


// 404 middleware
app.use((_req: Request, res: Response) => {res.status(404).send({ error: 'unknown endpoint' })})

// HTTP server
const httpServer = http.createServer(app)
const HOSTNAME = '0.0.0.0'
httpServer.listen(API_PORT, HOSTNAME, () => {
    console.log(`[remotetv]: HTTP server running on port ${API_PORT}`)
})
