import { API_PORT, isCollection, type Item, type ScanStatus } from '@remotetv/shared'
import cors from 'cors'
import express, { type Request, type Response } from 'express'
import mpvAPI from 'node-mpv'
import fs from 'node:fs'
import http from 'node:http'
import pathlib from 'node:path'
import { parseCli } from './cli.js'
import { createLibrary } from './librarylib.js'
import { getStatus as queryStatus, mpvErrcode } from './mpv.js'

// BEGIN: App initialization
const parsed_args = parseCli(process.argv)
if (parsed_args === undefined) {  // invalid or missing CLI arguments
    process.exit()
}
const args = parsed_args
let scan = createLibrary(args.collections_dirs, args.single_dirs, args.library_dirs)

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
const getStatus = () => queryStatus(mpv, scan.library, args.ytdl_path !== null)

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

const sendImage = (res: Response, route: string, img: string) => {
    res.status(200).sendFile(img, {}, err => {
        if (err) logError(route, err)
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

// List library
app.get('/ls/', (_req, res) => {
    res.status(200).json(scan.library)
})

// Rescan
app.get('/rescan/', (_req, res) => {
    scan = createLibrary(args.collections_dirs, args.single_dirs, args.library_dirs)
    res.status(200).json(scan.library)
})

// Get scanner errors and warnings
app.get('/scanstatus', (_req, res) => {
    const body: ScanStatus = { warnings: scan.warnings, errors: scan.errors }
    res.status(200).json(body)
})

// Get current playing status
app.get('/status', (_req, res) => {
    getStatus()
        .then(status => {res.status(200).json(status)})
        .catch((error: unknown) => {logError('/status/', error); res.status(500).send('Error getting status; see logs for more details')})
})

// Get image of a single, or global image of a collection
app.get('/image/:i0', (req, res) => {
    const media = scan.library[toIndex(req.params.i0) ?? -1]
    if (media === undefined) {res.status(400).send(`invalid index ${req.params.i0}`); return}
    const img = isCollection(media) ? media.global_img : media.item.img
    if (img === undefined) {res.status(404).send('No image found for this single'); return}
    sendImage(res, `/image/${req.params.i0}`, img)
})

// Get image of an item in a collection
app.get('/image/:i0/:i1/:i2', (req, res) => {
    const { i0, i1, i2 } = req.params
    const media = scan.library[toIndex(i0) ?? -1]
    const item = media !== undefined && isCollection(media) ? media.items[toIndex(i1) ?? -1]?.[toIndex(i2) ?? -1] : undefined
    if (item === undefined) {res.status(400).send(`invalid indices ${i0}, ${i1}, ${i2}`); return}
    if (item.img === undefined) {res.status(404).send('No image found for this collection'); return}
    sendImage(res, `/image/${i0}/${i1}/${i2}`, item.img)
})
// END: Endpoints for info


// BEGIN: Endpoints for controls
// Load a media by ID (index for single, or 3 comma-separated indices for collection)
app.get('/load/:id', (req, res) => {
    const { id } = req.params
    let item: Item | undefined

    if (id.includes(',')) {  // load a collection item
        const parts = id.split(',')
        if (parts.length !== 3) {res.status(400).send(`expected 3 indices, not ${parts.length}`); return}
        const invalid = parts.find(p => toIndex(p) === undefined)
        if (invalid !== undefined) {res.status(400).send(`${invalid} is not a valid positive integer`); return}
        const [i0, i1, i2] = parts.map(p => toIndex(p) as number) as [number, number, number]

        const media = scan.library[i0]
        item = media !== undefined && isCollection(media) ? media.items[i1]?.[i2] : undefined
        if (item === undefined) {res.status(400).send(`invalid indices ${i0}, ${i1}, ${i2}`); return}
    } else {  // load a single
        const index = toIndex(id)
        const media = index === undefined ? undefined : scan.library[index]
        if (media === undefined) {res.status(400).send(`${id} is not a valid index`); return}
        if (isCollection(media)) {res.status(400).send(`invalid index ${index}`); return}
        item = media.item
    }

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
