export interface ParsedMediaFilename {
    name: string
    quality: string | undefined
    release: number | undefined
}

/** Strip extension and extract quality/date if present in name, e.g. "Film (2004) [1080p].mkv". */
export function parseMediaFilename(filename: string): ParsedMediaFilename {
    const nameWithoutExtension = filename.replace(/\.[^/.]+$/, '')
    const titleMatch = nameWithoutExtension.match(/^(.*?)\s*(\(\d{4}\))?\s*(\[\d{3,4}p\])?$/)
    if (!titleMatch) return { name: '', quality: undefined, release: undefined }

    const dateMatch = nameWithoutExtension.match(/\((\d{4})\)/)
    const qualityMatch = nameWithoutExtension.match(/\[(\d{3,4}p)\]/)
    return {
        name: (titleMatch[1] ?? '').trim(),
        quality: qualityMatch?.[1],
        release: dateMatch?.[1] === undefined ? undefined : parseInt(dateMatch[1], 10),
    }
}

/** Turn "s01e02.mkv" / "e02.mkv" style labels into "Season 1 Episode 2" / "Episode 2" (optionally with a name). */
export function formatEpisodeString(input: string, name?: string): string {
    const base = input.replace(/\.[^/.]+$/, '').toLowerCase()

    const seasonEpisodeMatch = base.match(/^s(\d{1,2})e(\d{1,2})$/)
    if (seasonEpisodeMatch) {
        const season = parseInt(seasonEpisodeMatch[1]!, 10)
        const episode = parseInt(seasonEpisodeMatch[2]!, 10)
        return name === undefined ? `Season ${season} Episode ${episode}` : `Season ${season} Episode ${episode}: ${name}`
    }

    const episodeOnlyMatch = base.match(/^e(\d{1,2})$/)
    if (episodeOnlyMatch) {
        const episode = parseInt(episodeOnlyMatch[1]!, 10)
        return name === undefined ? `Episode ${episode}` : `${episode}. ${name}`
    }

    return base
}

/** Format duration seconds -> [minutes, seconds]. */
export function formatDuration(value: number): [number, number] {
    const minute = Math.floor(value / 60)
    const second = Math.max(0, Math.ceil(value - minute * 60) - 1)
    return [minute, second]
}

const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`)

/** Format [minutes, seconds] as "mm:ss". */
export const formatClock = ([m, s]: [number, number]) => `${pad(m)}:${pad(s)}`
