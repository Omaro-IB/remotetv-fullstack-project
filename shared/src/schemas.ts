import { z } from 'zod'

/** Predicate used to check that a path points at an existing file (backend only). */
export type PathCheck = (path: string) => boolean

export interface SchemaOptions {
    /** When given, every file path in an Item / Collection must satisfy this check. */
    isFile?: PathCheck
}

/**
 * Build the library schemas. The browser uses the plain schemas; the backend passes an
 * `isFile` check so paths in library JSON files are validated against the filesystem.
 */
export const createSchemas = ({ isFile }: SchemaOptions = {}) => {
    const filePath = isFile
        ? z.string().refine(isFile, { message: 'File does not exist or is not a file' })
        : z.string()

    const itemSchema = z.strictObject({
        path: filePath,
        img: filePath.optional(),
        sub: filePath.optional(),
        text: z.string().optional(),
        episode_name: z.string().optional(),
        release: z.number().optional(),
        quality: z.string().optional(),
        language: z.string().optional(),
    })

    const collectionSchema = z
        .strictObject({
            name: z.string(),
            items: z.array(z.array(itemSchema).min(1)).min(1),
            group_labels: z.array(z.string()).min(1),
            item_labels: z.array(z.array(z.string()).min(1)).min(1),
            global_img: filePath.optional(),
            global_text: z.string().optional(),
            global_release: z.number().optional(),
            global_quality: z.string().optional(),
            global_language: z.string().optional(),
        })
        .superRefine((value, ctx) => {
            // group_labels length must equal # of groups, item_labels lengths must equal # of items in each group
            const { items, group_labels, item_labels } = value
            if (group_labels.length !== items.length) {
                ctx.addIssue({ code: 'custom', message: 'Group labels must have same number of elements as the number of groups' })
            }
            if (item_labels.length !== items.length || items.some((group, i) => group.length !== item_labels[i]?.length)) {
                ctx.addIssue({ code: 'custom', message: 'Item labels must have same number of elements as the number of items in each corresponding group' })
            }
        })

    const singleSchema = z.strictObject({
        name: z.string(),
        item: itemSchema,
    })

    const libraryEntrySchema = z.union([collectionSchema, singleSchema])
    const librarySchema = z.array(libraryEntrySchema)

    return { itemSchema, collectionSchema, singleSchema, libraryEntrySchema, librarySchema }
}

export const { itemSchema, collectionSchema, singleSchema, libraryEntrySchema, librarySchema } = createSchemas()

/** A single media file and its metadata. */
export type Item = z.infer<typeof itemSchema>
/** A group of related media files (e.g. a TV series or album), organised in groups (seasons, discs...). */
export type Collection = z.infer<typeof collectionSchema>
/** A single standalone media file (e.g. a movie). */
export type Single = z.infer<typeof singleSchema>
export type LibraryEntry = Collection | Single
export type Library = LibraryEntry[]
