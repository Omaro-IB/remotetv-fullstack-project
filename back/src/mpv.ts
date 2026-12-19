import { isCollection, type Library, type PlayingStatus, type Status } from '@remotetv/shared'
import type NodeMpv from 'node-mpv'
import path from 'node:path'

interface TrackListEntry {
    type?: string
}

/** Extract node-mpv's numeric error code from a rejection value, if present. */
export const mpvErrcode = (error: unknown): number | undefined =>
    typeof error === 'object' && error !== null && 'errcode' in error && typeof error.errcode === 'number'
        ? error.errcode
        : undefined

const YOUTUBE_PREFIX = 'https://www.youtube.com/watch?v'

/** Locate a media path within the library. */
const findInLibrary = (library: Library, media_path: string): Pick<PlayingStatus, 'playing' | 'id' | 'group' | 'item'> | undefined => {
    for (const [id, media] of library.entries()) {
        if (isCollection(media)) {
            for (const [group, items] of media.items.entries()) {
                const item = items.findIndex(it => it.path === media_path)
                if (item !== -1) return { playing: media, id, group, item }
            }
        } else if (media.item.path === media_path) {
            return { playing: media, id }
        }
    }
    return undefined
}

/** Query MPV for its current state and match the playing file against the library. */
export const getStatus = async (mpv: NodeMpv, library: Library, ytdlEnabled: boolean): Promise<Status> => {
    const results = await Promise.allSettled([
        mpv.getProperty('path') as Promise<string>,
        mpv.getProperty('core-idle') as Promise<boolean>,
        mpv.getProperty('time-pos') as Promise<number>,
        mpv.getProperty('duration') as Promise<number>,
        mpv.getProperty('volume') as Promise<number>,
        mpv.getProperty('track-list') as Promise<unknown>,
    ])
    // Any failed property (MPV not running / nothing loaded) means nothing is playing
    if (results.some(r => r.status === 'rejected')) return { playing: false }
    const [media_path, idle, time, endTime, volume, trackList] = results.map(r => (r as PromiseFulfilledResult<unknown>).value) as
        [string, boolean, number, number, number, unknown]

    const tracks: TrackListEntry[] = Array.isArray(trackList) ? trackList : []

    // Media that is not in the library (YouTube, or a file removed by a rescan) is reported as a synthetic single
    const location = findInLibrary(library, media_path) ?? {
        playing: {
            name: ytdlEnabled && media_path.startsWith(YOUTUBE_PREFIX) ? `YouTube (${media_path})` : path.basename(media_path),
            item: { path: media_path },
        },
    }

    return {
        ...location,
        resumed: !idle,
        time,
        endTime,
        volume,
        subsavailable: tracks.some(t => t.type === 'sub'),
        multipleaudios: tracks.filter(t => t.type === 'audio').length > 1,
    }
}
