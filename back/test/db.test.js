import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LibraryDb } from '../dist/db.js'

/** Strip the ids the API adds, to compare against library-format input. */
const stripIds = entry => {
    const { id: _id, ...rest } = entry
    const stripItem = ({ id: _iid, ...item }) => item
    if ('items' in rest) return { ...rest, items: rest.items.map(group => group.map(stripItem)) }
    return { ...rest, item: stripItem(rest.item) }
}

const single = n => ({ name: `Movie ${n} (2004) [1080p].mkv`, item: { path: `/m/movie${n}.mkv`, release: 2004, quality: '1080p' } })
const collection = n => ({
    name: `Show ${n}`,
    items: [
        [{ path: `/s/${n}/s01e01.mkv`, img: `/s/${n}/s01e01.jpg` }, { path: `/s/${n}/s01e02.mkv`, episode_name: 'Two', text: 'Second' }],
        [{ path: `/s/${n}/s02e01.mkv`, sub: `/s/${n}/s02e01.srt` }],
    ],
    group_labels: ['Season 1', 'Season 2'],
    item_labels: [['s01e01.mkv', 's01e02.mkv'], ['s02e01.mkv']],
    global_img: `/s/${n}/global.jpg`,
    global_text: 'A show',
    global_release: 2020,
})

// Library-JSON style mix (singles and collections interleaved), then collections, then singles
const library = [
    single(0), collection(0), single(1), collection(1),
    ...Array.from({ length: 20 }, (_, i) => collection(i + 2)),
    ...Array.from({ length: 126 }, (_, i) => single(i + 2)),
]

const loaded = () => {
    const db = new LibraryDb()
    db.replaceLibrary(library)
    return db
}

test('pages through the library in scan order, 100 per page', () => {
    const db = loaded()
    const p0 = db.getLibraryPage(0)
    const p1 = db.getLibraryPage(1)
    assert.equal(p0.entries.length, 100)
    assert.equal(p0.total, library.length)
    assert.equal(p0.next_page, 1)
    assert.equal(p1.entries.length, library.length - 100)
    assert.equal(p1.next_page, null)
    assert.deepEqual(db.getLibraryPage(2).entries, [])
})

test('entries round-trip to the library format (collections whole)', () => {
    const db = loaded()
    const all = [...db.getLibraryPage(0).entries, ...db.getLibraryPage(1).entries]
    assert.deepEqual(all.map(stripIds), library)
})

test('ids are unique per table and usable for item lookups', () => {
    const db = loaded()
    const show = db.getLibraryPage(0).entries[1]
    const item = show.items[1][0]
    assert.deepEqual(db.getItem(item.id), item)
    assert.deepEqual(db.getCollectionImg(show.id), { found: true, img: '/s/0/global.jpg' })
    assert.deepEqual(db.getCollectionImg(9999), { found: false })
    assert.equal(db.getItem(9999), undefined)
})

test('search filters by name, case-insensitively, with LIKE wildcards escaped', () => {
    const db = loaded()
    const shows = db.getLibraryPage(0, 'show 1')
    assert.deepEqual(shows.entries.map(e => e.name), ['Show 1', ...Array.from({ length: 10 }, (_, i) => `Show 1${i}`)])
    assert.equal(shows.total, 11)
    assert.equal(shows.next_page, null)
    assert.equal(db.getLibraryPage(0, '%').total, 0)
    assert.equal(db.getLibraryPage(0, '_').total, 0)
    assert.equal(db.getLibraryPage(0, '[1080p]').total, 128)
})

test('finds what is playing by path', () => {
    const db = loaded()
    const fromSingle = db.findPlayingByPath('/m/movie1.mkv')
    assert.equal(fromSingle.playing.name, single(1).name)
    assert.equal(fromSingle.group, undefined)

    const fromCollection = db.findPlayingByPath('/s/1/s01e02.mkv')
    assert.equal(fromCollection.playing.name, 'Show 1')
    assert.equal(fromCollection.group, 0)
    assert.equal(fromCollection.item, 1)
    assert.deepEqual(stripIds(fromCollection.playing), collection(1))

    assert.equal(db.findPlayingByPath('/nowhere.mkv'), undefined)
})

test('replaceLibrary fully replaces the previous library', () => {
    const db = loaded()
    db.replaceLibrary([collection(99)])
    const page = db.getLibraryPage(0)
    assert.equal(page.total, 1)
    assert.deepEqual(page.entries.map(stripIds), [collection(99)])
    assert.equal(db.findPlayingByPath('/m/movie1.mkv'), undefined)
})
