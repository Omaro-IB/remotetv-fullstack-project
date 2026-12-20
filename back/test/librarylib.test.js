import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { createLibrary } from '../dist/librarylib.js'

const expectedFile = new URL('./fixtures/scan-expected.json', import.meta.url)

/** Build a media tree covering the scanner's layouts and fallbacks under `root`. */
const buildTree = root => {
    const mk = (rel, content = '') => {
        const p = path.join(root, rel)
        fs.mkdirSync(path.dirname(p), { recursive: true })
        fs.writeFileSync(p, content)
    }
    const dir = rel => fs.mkdirSync(path.join(root, rel), { recursive: true })

    // Flat collection: per-episode image/sub/mediainfo, invalid mediainfo, global.mediainfo, two global images
    mk('tv/Flat/e01.mkv'); mk('tv/Flat/e01.jpg'); mk('tv/Flat/e01.srt')
    mk('tv/Flat/e01.mediainfo', '{"text":"one","episode_name":"One","release":"2001x","quality":"720p","language":"en","junk":1}')
    mk('tv/Flat/e02.MKV'); mk('tv/Flat/e02.mediainfo', 'not json')
    mk('tv/Flat/global.mediainfo', '{"text":"Flat show","release":1999}'); mk('tv/Flat/global.png'); mk('tv/Flat/global.jpg')
    // Seasons, with companions only found by searching nested folders, and two candidate mediainfos
    mk('tv/Seasons/s01/e01.mkv'); mk('tv/Seasons/s01/e02.mkv'); mk('tv/Seasons/s01/art/cover.png'); mk('tv/Seasons/s01/art/other.webp')
    mk('tv/Seasons/s02/e01.mp4'); mk('tv/Seasons/s02/e02.mp4'); mk('tv/Seasons/s02/subs/eng.vtt')
    mk('tv/Seasons/poster.jpg'); mk('tv/Seasons/info.mediainfo', '{"text":"seasons"}'); mk('tv/Seasons/other.mediainfo', '{"text":"other"}')
    mk('tv/Seasons/.hidden/e99.mkv')
    // Media in the collection folder plus season folders
    mk('tv/Mixed/pilot.mkv'); mk('tv/Mixed/s01/e01.mkv'); mk('tv/Mixed/s01/e02.mkv'); mk('tv/Mixed/special/x.mkv')
    mk('tv/Mixed/poster.jpg'); mk('tv/Mixed/m.mediainfo', '{"quality":"4k"}')
    mk('tv/Mixed2/pilot.mkv'); mk('tv/Mixed2/a.jpg'); mk('tv/Mixed2/b.jpg')
    // One media file per sub-folder
    mk('tv/OnePer/ep1/ep1.mkv'); mk('tv/OnePer/ep2/ep2.mkv'); mk('tv/OnePer/ep2/ep2.png'); mk('tv/OnePer/ep3/deep/ep3.avi')
    // No media
    mk('tv/Empty/readme.txt'); dir('tv/EmptyDirs/a'); dir('tv/EmptyDirs/b')
    // Folders named like images: an episode image and a global image that are not files
    mk('tv/DirCompanion/e01.mkv'); dir('tv/DirCompanion/e01.jpg')
    mk('tv/DirGlobal/s01/e01.mkv'); mk('tv/DirGlobal/s01/e02.mkv'); dir('tv/DirGlobal/cover.png')
    // Symlinks to a folder and to a file
    mk('tv/Linked/real/e01.mkv'); mk('tv/Linked/real/e02.mkv')
    fs.symlinkSync('real', path.join(root, 'tv/Linked/link'))
    fs.symlinkSync('../../Flat/e01.jpg', path.join(root, 'tv/Linked/real/e01.jpg'))
    // Hidden collection, and a file where collections are expected
    mk('tv/.Hidden/e01.mkv'); mk('tv/notadir.mkv')
    // Singles: nested, hidden folders skipped (hidden files kept), ambiguous images
    mk('movies/A/A (2001) [1080p].mkv'); mk('movies/A/A (2001) [1080p].jpg'); mk('movies/A/A (2001) [1080p].mediainfo', '{"release":2001}')
    mk('movies/B/b.mp4'); mk('movies/B/x.png'); mk('movies/B/y.png'); mk('movies/B/sub/z.ass')
    mk('movies/C/deeper/c.webm'); mk('movies/.skip/d.mkv'); mk('movies/.e.mkv'); mk('movies/F/f.mkv'); mk('movies/F/f.lrc')
    // Library JSON files: one valid, one pointing at a missing file
    mk('lib.json', JSON.stringify([
        { name: 'Manual', item: { path: path.join(root, 'movies/F/f.mkv'), img: path.join(root, 'movies/A/A (2001) [1080p].jpg') } },
        { name: 'ManualC', items: [[{ path: path.join(root, 'movies/F/f.mkv') }]], group_labels: ['G'], item_labels: [['f']] },
    ]))
    mk('badlib.json', '[{"name":"Bad","item":{"path":"/nope.mkv"}}]')
}

const withTree = fn => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'remotetv-scan-'))
    try {
        buildTree(root)
        return fn(root)
    } finally {
        fs.rmSync(root, { recursive: true, force: true })
    }
}

const scan = root => createLibrary(
    [path.join(root, 'tv')],
    [path.join(root, 'movies')],
    [path.join(root, 'lib.json'), path.join(root, 'badlib.json')],
)

/** Replace the temporary root in every path with `<root>`, so results can be compared across runs. */
const relativize = (value, root) => JSON.parse(JSON.stringify(value).replaceAll(root, '<root>'))

test('scan result matches the recorded library, warnings and errors', () => {
    const actual = withTree(root => relativize(scan(root), root))
    if (process.env.UPDATE_SCAN_FIXTURE === '1') {
        fs.writeFileSync(expectedFile, JSON.stringify(actual, null, 2) + '\n')
    }
    assert.deepEqual(actual, JSON.parse(fs.readFileSync(expectedFile, 'utf8')))
})

test('each directory is read once per scan, with no per-file stat or exists checks', () => {
    withTree(root => {
        const calls = { readdirSync: [], statSync: 0, existsSync: 0 }
        const originals = { readdirSync: fs.readdirSync, statSync: fs.statSync, existsSync: fs.existsSync }
        fs.readdirSync = (dir, ...rest) => {calls.readdirSync.push(path.resolve(String(dir))); return originals.readdirSync(dir, ...rest)}
        fs.statSync = (...args) => {calls.statSync++; return originals.statSync(...args)}
        fs.existsSync = (...args) => {calls.existsSync++; return originals.existsSync(...args)}
        try {
            createLibrary([path.join(root, 'tv')], [path.join(root, 'movies')], [])
        } finally {
            Object.assign(fs, originals)
        }
        assert.equal(new Set(calls.readdirSync).size, calls.readdirSync.length, 'a directory was read twice')
        assert.equal(calls.existsSync, 0)
        assert.equal(calls.statSync, 3, 'only the symlinks (link, real/e01.jpg, link/e01.jpg) are stat-ed')
    })
})

test('a broken symlink is skipped instead of aborting the scan', () => {
    withTree(root => {
        fs.symlinkSync('missing.mkv', path.join(root, 'movies/F/broken.mkv'))
        fs.symlinkSync('missing', path.join(root, 'tv/Broken'))
        const result = relativize(scan(root), root)
        const expected = JSON.parse(fs.readFileSync(expectedFile, 'utf8'))
        assert.deepEqual(result, expected)
    })
})
