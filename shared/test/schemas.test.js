import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createSchemas, isCollection, librarySchema } from '../dist/index.js'

const single = { name: 'Movie.mp4', item: { path: '/m/Movie.mp4', release: 2004, quality: '1080p' } }
const collection = {
    name: 'Show',
    items: [[{ path: '/s/s1e1.mkv' }, { path: '/s/s1e2.mkv', episode_name: 'Two' }], [{ path: '/s/s2e1.mkv' }]],
    group_labels: ['Season 1', 'Season 2'],
    item_labels: [['s01e01.mkv', 's01e02.mkv'], ['s02e01.mkv']],
    global_text: 'A show',
}

test('accepts a valid library of singles and collections', () => {
    const result = librarySchema.safeParse([single, collection])
    assert.ok(result.success)
    assert.equal(isCollection(result.data[0]), false)
    assert.equal(isCollection(result.data[1]), true)
})

test('rejects mismatched group_labels length', () => {
    assert.equal(librarySchema.safeParse([{ ...collection, group_labels: ['Season 1'] }]).success, false)
})

test('rejects mismatched item_labels shape', () => {
    assert.equal(librarySchema.safeParse([{ ...collection, item_labels: [['a'], ['b']] }]).success, false)
})

test('rejects unknown keys and wrong types (like Joi did)', () => {
    assert.equal(librarySchema.safeParse([{ ...single, extra: 1 }]).success, false)
    assert.equal(librarySchema.safeParse([{ ...single, item: { path: '/x', release: '2004' } }]).success, false)
    assert.equal(librarySchema.safeParse([{ ...collection, items: [] }]).success, false)
})

test('isFile option validates paths', () => {
    const { librarySchema: fsSchema } = createSchemas({ isFile: p => p.startsWith('/m/') })
    assert.ok(fsSchema.safeParse([single]).success)
    assert.equal(fsSchema.safeParse([{ ...single, item: { path: '/other' } }]).success, false)
})
