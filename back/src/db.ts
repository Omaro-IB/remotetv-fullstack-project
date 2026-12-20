import {
    LIBRARY_PAGE_SIZE,
    isCollection,
    type ApiCollection,
    type ApiItem,
    type ApiLibraryEntry,
    type ApiSingle,
    type Item,
    type Library,
    type LibraryPage,
} from '@remotetv/shared'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'

/**
 * In-memory SQLite store for the library.
 *
 * A collection's 2D `items` array is normalized into `collection_group` (one row per inner array,
 * holding its `group_labels` entry) and `collection_item` (one row per item, holding its
 * `item_labels` entry). `single.position` and `collection.position` share one numbering: the
 * entry's index in the scanned Library, which is the order of the `/ls` feed.
 */
const SCHEMA = `
PRAGMA foreign_keys = ON;
CREATE TABLE item (
    id INTEGER PRIMARY KEY,
    path TEXT NOT NULL,
    img TEXT,
    sub TEXT,
    text TEXT,
    episode_name TEXT,
    release INTEGER,
    quality TEXT,
    language TEXT
);
CREATE INDEX item_path ON item(path);
CREATE TABLE single (
    id INTEGER PRIMARY KEY,
    position INTEGER NOT NULL UNIQUE,
    name TEXT NOT NULL,
    item_id INTEGER NOT NULL UNIQUE REFERENCES item(id)
);
CREATE TABLE collection (
    id INTEGER PRIMARY KEY,
    position INTEGER NOT NULL UNIQUE,
    name TEXT NOT NULL,
    global_img TEXT,
    global_text TEXT,
    global_release INTEGER,
    global_quality TEXT,
    global_language TEXT
);
CREATE TABLE collection_group (
    id INTEGER PRIMARY KEY,
    collection_id INTEGER NOT NULL REFERENCES collection(id),
    position INTEGER NOT NULL,
    label TEXT NOT NULL,
    UNIQUE (collection_id, position)
);
CREATE TABLE collection_item (
    group_id INTEGER NOT NULL REFERENCES collection_group(id),
    position INTEGER NOT NULL,
    item_id INTEGER NOT NULL UNIQUE REFERENCES item(id),
    label TEXT NOT NULL,
    PRIMARY KEY (group_id, position)
);
`

type Row = Record<string, SQLInputValue>

/** Item columns, selected with an `i_` prefix so they don't clash with joined tables. */
const ITEM_COLUMNS = ['path', 'img', 'sub', 'text', 'episode_name', 'release', 'quality', 'language'] as const
const ITEM_SELECT = ['i.id AS i_id', ...ITEM_COLUMNS.map(c => `i.${c} AS i_${c}`)].join(', ')

const COLLECTION_COLUMNS = ['global_img', 'global_text', 'global_release', 'global_quality', 'global_language'] as const

/** Copy `columns` from `row` (read as `${prefix}${column}`) into `target`, omitting SQL NULLs. */
const copyColumns = (target: Record<string, unknown>, row: Row, columns: readonly string[], prefix = '') => {
    for (const c of columns) {
        const v = row[`${prefix}${c}`]
        if (v !== null && v !== undefined) target[c] = v
    }
}

const rowToItem = (row: Row): ApiItem => {
    const item: Record<string, unknown> = { id: Number(row.i_id) }
    copyColumns(item, row, ITEM_COLUMNS, 'i_')
    return item as ApiItem
}

/** Placeholders for an `IN (...)` list of `n` values. */
const placeholders = (n: number) => Array(n).fill('?').join(', ')

export interface PlayingLocation {
    playing: ApiLibraryEntry
    group?: number
    item?: number
}

export class LibraryDb {
    readonly db: DatabaseSync

    constructor() {
        this.db = new DatabaseSync(':memory:')
        this.db.exec(SCHEMA)
    }

    /** Replace the whole library (atomically), keeping the array order as the feed order. */
    replaceLibrary(library: Library) {
        const { db } = this
        const insertItem = db.prepare(`INSERT INTO item (${ITEM_COLUMNS.join(', ')}) VALUES (${placeholders(ITEM_COLUMNS.length)})`)
        const insertSingle = db.prepare('INSERT INTO single (position, name, item_id) VALUES (?, ?, ?)')
        const insertCollection = db.prepare(
            `INSERT INTO collection (position, name, ${COLLECTION_COLUMNS.join(', ')}) VALUES (${placeholders(COLLECTION_COLUMNS.length + 2)})`)
        const insertGroup = db.prepare('INSERT INTO collection_group (collection_id, position, label) VALUES (?, ?, ?)')
        const insertCollectionItem = db.prepare('INSERT INTO collection_item (group_id, position, item_id, label) VALUES (?, ?, ?, ?)')

        const addItem = (item: Item) => insertItem.run(...ITEM_COLUMNS.map(c => item[c] ?? null)).lastInsertRowid

        db.exec('BEGIN')
        try {
            db.exec('DELETE FROM collection_item; DELETE FROM collection_group; DELETE FROM collection; DELETE FROM single; DELETE FROM item;')
            for (const [position, entry] of library.entries()) {
                if (isCollection(entry)) {
                    const collectionId = insertCollection.run(position, entry.name, ...COLLECTION_COLUMNS.map(c => entry[c] ?? null)).lastInsertRowid
                    for (const [g, group] of entry.items.entries()) {
                        const groupId = insertGroup.run(collectionId, g, entry.group_labels[g] ?? '').lastInsertRowid
                        for (const [i, item] of group.entries()) {
                            insertCollectionItem.run(groupId, i, addItem(item), entry.item_labels[g]?.[i] ?? '')
                        }
                    }
                } else {
                    insertSingle.run(position, entry.name, addItem(entry.item))
                }
            }
            db.exec('COMMIT')
        } catch (error) {
            db.exec('ROLLBACK')
            throw error
        }
    }

    /** One page of the library feed, optionally filtered by a case-insensitive substring of the name. */
    getLibraryPage(page: number, q = ''): LibraryPage {
        const pattern = `%${q.replace(/[\\%_]/g, c => `\\${c}`)}%`
        const matching = `
            SELECT 'c' AS kind, id, position FROM collection WHERE name LIKE :pattern ESCAPE '\\'
            UNION ALL
            SELECT 's' AS kind, id, position FROM single WHERE name LIKE :pattern ESCAPE '\\'`

        const { total } = this.db.prepare(`SELECT COUNT(*) AS total FROM (${matching})`).get({ pattern }) as { total: number }
        const rows = this.db.prepare(`${matching} ORDER BY position LIMIT :limit OFFSET :offset`)
            .all({ pattern, limit: LIBRARY_PAGE_SIZE, offset: page * LIBRARY_PAGE_SIZE }) as { kind: 'c' | 's', id: number }[]

        const singles = this.getSingles(rows.filter(r => r.kind === 's').map(r => r.id))
        const collections = this.getCollections(rows.filter(r => r.kind === 'c').map(r => r.id))
        const entries = rows.map(r => (r.kind === 's' ? singles.get(r.id) : collections.get(r.id)))
            .filter((e): e is ApiLibraryEntry => e !== undefined)

        return {
            entries,
            total,
            next_page: (page + 1) * LIBRARY_PAGE_SIZE < total ? page + 1 : null,
        }
    }

    /** Singles by id. */
    getSingles(ids: number[]): Map<number, ApiSingle> {
        const result = new Map<number, ApiSingle>()
        if (ids.length === 0) return result
        const rows = this.db.prepare(`
            SELECT s.id AS s_id, s.name AS s_name, ${ITEM_SELECT}
            FROM single s JOIN item i ON i.id = s.item_id
            WHERE s.id IN (${placeholders(ids.length)})`).all(...ids) as Row[]
        for (const row of rows) {
            result.set(Number(row.s_id), { id: Number(row.s_id), name: String(row.s_name), item: rowToItem(row) })
        }
        return result
    }

    /** Collections by id, with all their groups and items, using one query for the collections and one for their items. */
    getCollections(ids: number[]): Map<number, ApiCollection> {
        const result = new Map<number, ApiCollection>()
        if (ids.length === 0) return result
        const idList = placeholders(ids.length)

        const collectionRows = this.db.prepare(`SELECT * FROM collection WHERE id IN (${idList})`).all(...ids) as Row[]
        for (const row of collectionRows) {
            const collection: Record<string, unknown> = { id: Number(row.id), name: String(row.name), items: [], group_labels: [], item_labels: [] }
            copyColumns(collection, row, COLLECTION_COLUMNS)
            result.set(Number(row.id), collection as ApiCollection)
        }

        // Rows arrive ordered by group then item, so a new group starts whenever (collection, group) changes
        const itemRows = this.db.prepare(`
            SELECT g.collection_id AS c_id, g.id AS g_id, g.label AS g_label, ci.label AS ci_label, ${ITEM_SELECT}
            FROM collection_group g
            JOIN collection_item ci ON ci.group_id = g.id
            JOIN item i ON i.id = ci.item_id
            WHERE g.collection_id IN (${idList})
            ORDER BY g.collection_id, g.position, ci.position`).all(...ids) as Row[]
        let lastGroup: unknown = null
        for (const row of itemRows) {
            const collection = result.get(Number(row.c_id))
            if (collection === undefined) continue
            if (row.g_id !== lastGroup) {
                collection.items.push([])
                collection.group_labels.push(String(row.g_label))
                collection.item_labels.push([])
                lastGroup = row.g_id
            }
            collection.items.at(-1)?.push(rowToItem(row))
            collection.item_labels.at(-1)?.push(String(row.ci_label))
        }
        return result
    }

    getItem(id: number): ApiItem | undefined {
        const row = this.db.prepare(`SELECT ${ITEM_SELECT} FROM item i WHERE i.id = ?`).get(id) as Row | undefined
        return row === undefined ? undefined : rowToItem(row)
    }

    /** Whether a collection exists, and its global image (if any). */
    getCollectionImg(id: number): { found: boolean, img?: string } {
        const row = this.db.prepare('SELECT global_img FROM collection WHERE id = ?').get(id) as { global_img: string | null } | undefined
        if (row === undefined) return { found: false }
        return row.global_img === null ? { found: true } : { found: true, img: row.global_img }
    }

    /** Find the library entry (and group/item position for collections) containing the media at `path`. */
    findPlayingByPath(path: string): PlayingLocation | undefined {
        const row = this.db.prepare(`
            SELECT s.id AS s_id, g.collection_id AS c_id, g.position AS g_pos, ci.position AS ci_pos
            FROM item i
            LEFT JOIN single s ON s.item_id = i.id
            LEFT JOIN collection_item ci ON ci.item_id = i.id
            LEFT JOIN collection_group g ON g.id = ci.group_id
            WHERE i.path = ?
            ORDER BY COALESCE(
                (SELECT position FROM single WHERE id = s.id),
                (SELECT position FROM collection WHERE id = g.collection_id))
            LIMIT 1`).get(path) as Row | undefined
        if (row === undefined) return undefined

        if (row.s_id !== null) {
            const single = this.getSingles([Number(row.s_id)]).get(Number(row.s_id))
            return single === undefined ? undefined : { playing: single }
        }
        const collection = this.getCollections([Number(row.c_id)]).get(Number(row.c_id))
        return collection === undefined ? undefined : { playing: collection, group: Number(row.g_pos), item: Number(row.ci_pos) }
    }
}
