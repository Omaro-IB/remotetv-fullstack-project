import { isCollection, isLibraryEntry, isPlaying, type PlayingStatus } from "@remotetv/shared/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { FaXmark } from "react-icons/fa6";
import { MdOutlineSubtitles, MdRefresh } from "react-icons/md";
import { FaAngleRight, FaBackward, FaForward, FaPause, FaPlay, FaVolumeDown } from "react-icons/fa";
import { SlSpeech } from "react-icons/sl";
import Slider from "@mui/material/Slider";
import { collectionImgUrl, itemImgUrl } from "../api/client";
import { useCycleAudio, usePlayPause, useSeek, useSkip, useStop, useToggleSub, useVolume } from "../api/mutations";
import { queryKeys, statusQuery } from "../api/queries";
import { formatClock, formatDuration, formatEpisodeString, parseMediaFilename } from "../lib/format";
import { useErrorMessage, useUi } from "../lib/ui";

interface TimeSelectorProps {
    dark: boolean
    onCloseClick: () => void
    maxMinutes: number
    minutes: string
    seconds: string
    onMinutesChange: (m: string) => void
    onSecondsChange: (s: string) => void
    onSubmit: () => void
}

const TimeSelector = ({dark, onCloseClick, maxMinutes, minutes, seconds, onMinutesChange, onSecondsChange, onSubmit}: TimeSelectorProps) => (
    <div>
        {/* Close selector */}
        <div className={"w-7 h-7 mb-5"}>
            <button onClick={onCloseClick}>
                <FaXmark className={dark ? "fill-dark-primary w-7 h-7" : "fill-primary w-7 h-7"}/>
            </button>
        </div>
        {/* Selector */}
        <div className={"flex flex-row w-fit mx-auto items-center"}>
            <p className={"mr-2"}>Set time: </p>
            <input className={dark ? "bg-dark-surface" : "bg-surface"} type="number" min="0" max={maxMinutes} value={minutes} onChange={(e) => {onMinutesChange(e.target.value)}}/>
            <p className={"mx-2"}>:</p>
            <input className={dark ? "bg-dark-surface" : "bg-surface"} type="number" min="0" max="60" value={seconds} onChange={(e) => {onSecondsChange(e.target.value)}}/>
            <button onClick={onSubmit} className={dark ? "bg-dark-primary-container w-fit p-1 mx-1 text-dark-primary-container-on rounded drop-shadow-md shadow-dark-shadow ml-4" : "bg-primary-container w-fit p-1 mx-1 text-primary-container-on rounded drop-shadow-md ml-4"}>
                Submit
            </button>
        </div>
    </div>
)

/** Everything the player displays, derived from a PlayingStatus. */
const describePlaying = (status: PlayingStatus, dark: boolean) => {
    const {playing, group, item} = status
    const placeholder = dark ? '/unknown_img_dark.png' : '/unknown_img.png'

    if (isCollection(playing) && group !== undefined && item !== undefined) {
        const thisItem = playing.items[group]?.[item]
        let image = placeholder
        if (thisItem?.img !== undefined) image = itemImgUrl(thisItem.id)
        else if (playing.global_img !== undefined) image = collectionImgUrl(playing.id)
        return {
            title: playing.name,
            groupLabel: playing.group_labels[group],
            itemLabel: playing.item_labels[group]?.[item],
            image,
            sub: thisItem?.sub,
            details: thisItem?.text ?? playing.global_text ?? "",
            episodeName: thisItem?.episode_name ?? "",
        }
    }

    // A single from the library, or external media (e.g. YouTube) whose item only has a path
    const thisItem = isCollection(playing) || !isLibraryEntry(playing) ? undefined : playing.item
    return {
        title: playing.name,
        groupLabel: undefined,
        itemLabel: undefined,
        image: thisItem?.img !== undefined ? itemImgUrl(thisItem.id) : placeholder,
        sub: thisItem?.sub,
        details: thisItem?.text ?? "",
        episodeName: thisItem?.episode_name ?? "",
    }
}

const HomePage = () => {
    const {dark} = useUi()
    const queryClient = useQueryClient()

    // Media status
    const {data: status, isError, refetch, dataUpdatedAt} = useQuery(statusQuery)
    useErrorMessage(isError, "Error getting media player status from server")
    const playing = status !== undefined && isPlaying(status) ? status : undefined

    // Media controls
    const playPause = usePlayPause()
    const stop = useStop()
    const seek = useSeek()
    const skip = useSkip()
    const setVolume = useVolume()
    const toggleSub = useToggleSub()
    const cycleAudio = useCycleAudio()

    // UI state
    const [skipBy, setSkipBy] = useState(10);
    const [timeSelector, setTimeSelector] = useState<{minutes: string, seconds: string} | null>(null);

    // If media is playing, assume +1 second every second since the last status update
    const [elapsed, setElapsed] = useState(0)
    useEffect(() => setElapsed(0), [dataUpdatedAt])
    const endTime = playing?.endTime ?? 0
    const timestamp = Math.min(endTime, (playing?.time ?? 0) + elapsed)
    const reachedEnd = playing !== undefined && timestamp >= endTime
    useEffect(() => {
        if (playing?.resumed && !reachedEnd) {
            const interval = setTimeout(() => setElapsed(e => e + 1), 1000)
            return () => clearTimeout(interval)
        }
    })
    // When the local clock reaches the end, ask MPV what is actually going on
    useEffect(() => {
        if (reachedEnd && elapsed > 0) void queryClient.invalidateQueries({queryKey: queryKeys.status})
    }, [reachedEnd, elapsed, queryClient])

    const info = playing === undefined ? undefined : describePlaying(playing, dark)
    const title = info?.title ?? "Loading..."
    const hasSub = info?.sub !== undefined || playing?.subsavailable === true
    const hasMultipleAudio = playing?.multipleaudios === true
    const details = info?.details ?? ""
    const episodeName = info?.episodeName ?? ""
    const isResumed = playing?.resumed ?? false

    const endTimeMS = formatDuration(endTime)
    const currentTimeMS = formatDuration(timestamp)

    return (
        <div className={dark ? "text-dark-surface-on" : "text-surface-on"}>
            {/* Media player */}
            <div className={playing === undefined ? "hidden" : ""}>
                <div className={dark ? "bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-dark-gradient1 via-dark-gradient2 to-dark-gradient3 p-8 min-h-screen h-full" : "bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-gradient1 via-gradient2 to-gradient3 p-8 min-h-screen h-full"}>
                    <div
                        className={dark ? "p-4 rounded-2xl w-96 max-w-full m-auto relative z-[1] bg-dark-surface-trans backdrop-blur-2xl" : "p-4 rounded-2xl w-96 max-w-full m-auto relative z-[1] bg-surface-trans backdrop-blur-2xl"}>
                        {/* Top buttons */}
                        <div className={"mb-4 flex flex-row justify-between"}>
                            <button className={"flex flex-row items-center cursor-pointer"} onClick={() => stop.mutate()}>
                                <FaXmark
                                    className={dark ? "w-6 h-6 fill-error-container" : "w-6 h-6 fill-dark-error-container"}/>
                                <p className={dark ? "text-sm text-error-container" : "text-sm text-dark-error-container"}> Stop
                                    playback </p>
                            </button>
                            <button className={"flex flex-row items-center cursor-pointer"} onClick={() => void refetch()}>
                                <MdRefresh
                                    className={dark ? "w-6 h-6 fill-dark-surface-on" : "w-6 h-6 fill-surface-on"}/>
                                <p className={dark ? "text-sm text-dark-surface-on" : "text-sm text-surface-on"}> Update
                                    status </p>
                            </button>
                        </div>

                        {/* Image and labels */}
                        <div className={"mb-4 flex flex-row"}>
                            <div className={"w-32 h-32 overflow-hidden rounded-lg shadow-lg"}>
                                <img
                                    className={"w-full h-full object-cover"}
                                    alt={`Image for ${title}`}
                                    src={info?.image}
                                />
                            </div>
                            <div className={"text-left ml-4 mr-auto w-fit h-full overflow-scroll"}>
                                <strong className={"text-lg"}>{parseMediaFilename(title).name}</strong>
                                <div className={(info?.groupLabel === undefined || info.itemLabel === undefined) ? "hidden" : ""}>
                                    <p className={"mt-1 italic"}>{info?.groupLabel}</p>
                                    <FaAngleRight className={"inline ml-0.5"}></FaAngleRight><p
                                    className={"text-md inline"}>{info?.itemLabel === undefined ? undefined : formatEpisodeString(info.itemLabel)}</p>
                                </div>
                            </div>
                        </div>

                        {/* Time seeker */}
                        <div className={"flex items-center justify-between gap-3"}>
                            <button className={dark ? "underline text-dark-tertiary" : "underline text-tertiary"}
                                    onClick={() => setTimeSelector({minutes: String(currentTimeMS[0]), seconds: String(currentTimeMS[1])})}>
                                {formatClock(currentTimeMS)}
                            </button>
                            <Slider aria-label="time-indicator" size="small" value={timestamp} min={0} step={1}
                                    max={endTime} onChangeCommitted={(_, value) => seek.mutate(value as number)}
                                    sx={dark ? {color: 'rgba(255, 255, 255,0.87)', height: 4} : {color: 'rgba(0,0,0,0.87)', height: 4}}/>
                            <p>{formatClock(endTimeMS)}</p>
                        </div>

                        {/* Back / Play / Forward buttons */}
                        <div className={"ml-20 flex flex-row gap-7 my-4"}>
                            <button onClick={() => skip.mutate(-skipBy)}><FaBackward className={"w-8 h-8 cursor-pointer"}></FaBackward>
                            </button>
                            <button onClick={() => playPause.mutate()}><FaPlay
                                className={isResumed ? "hidden" : "w-8 h-8 cursor-pointer"}></FaPlay> <FaPause
                                className={!isResumed ? "hidden" : "w-8 h-8 cursor-pointer"}></FaPause></button>
                            <button onClick={() => skip.mutate(skipBy)}><FaForward className={"w-8 h-8 cursor-pointer"}></FaForward>
                            </button>
                            <div className={"w-10 flex flex-1"}>
                                <input className={dark ? "bg-dark-surface" : "bg-surface"} type="number" min="0"
                                       max={`99`}
                                       value={isNaN(skipBy) ? "" : skipBy} onChange={(e) => {
                                    setSkipBy(parseInt(e.target.value))
                                }}/>
                                <p className={"ml-2"}> s </p>
                            </div>
                        </div>
                        <div>
                        </div>

                        {/* Volume control */}
                        <div className={"flex items-center justify-between gap-3"}>
                            <FaVolumeDown className={"m-2 w-6 h-6"}/>
                            <Slider className={"ml-1"} aria-label="Volume" value={playing?.volume ?? 0}
                                    onChange={(_, value) => setVolume.mutate(value as number)} min={0} step={5} max={100}
                                    sx={{
                                        color: dark ? 'rgba(255,255,255,0.87)' : 'rgba(0,0,0,0.87)',
                                        '& .MuiSlider-track': {border: 'none',},
                                        '& .MuiSlider-thumb': {
                                            width: 24,
                                            height: 24,
                                            backgroundColor: dark ? '#bfbfbf' : '#fff',
                                            '&::before': {boxShadow: '0 4px 8px rgba(0,0,0,0.4)',},
                                            '&:hover, &.Mui-focusVisible, &.Mui-active': {boxShadow: 'none',},
                                        },
                                    }}/>
                            <button
                                className={!hasSub ? "hidden" : (dark ? "z-10 w-12 h-fit ml-2 bg-dark-primary-on p-1 rounded cursor-pointer drop-shadow-md shadow-dark-shadow" : "z-10 w-fit h-fit ml-2 bg-primary-on p-1 rounded cursor-pointer drop-shadow-md")}
                                onClick={() => toggleSub.mutate()}>
                                <MdOutlineSubtitles className={"w-6 h-6"}/>
                            </button>
                            <button
                                className={!hasMultipleAudio ? "hidden" : (dark ? "z-10 w-12 h-fit bg-dark-primary-on p-1 rounded cursor-pointer drop-shadow-md shadow-dark-shadow" : "z-10 w-fit h-fit bg-primary-on p-1 rounded cursor-pointer drop-shadow-md")}
                                onClick={() => cycleAudio.mutate()}>
                                <SlSpeech className={"w-6 h-6 p-0.5"}/>
                            </button>
                            <div className={hasSub || hasMultipleAudio ? "hidden" : "w-14"}></div>
                        </div>
                    </div>

                    {/* Media details if mediainfo is present */}
                    <div className={details === "" ? "hidden" : "w-1/2 max-w-full mx-auto mt-10"}>
                        <h1 className={"text-2xl"}><strong>{`Details${episodeName === "" ? ":" : " of \"" + episodeName + "\":"}`}</strong></h1>
                        <p className={"text-lg text-left mt-2"}>{details}</p>
                    </div>
                </div>
            </div>

            {/*  Info component - displayed if nothing is playing */}
            <div className={playing !== undefined ? "hidden" : ""}>
                <div
                    className={dark ? "bg-dark-surface rounded-lg px-6 py-8 shadow-xl shadow-dark-shadow w-11/12 mx-auto mt-10 flex flex-col items-start gap-4" : "bg-surface rounded-lg px-6 py-8 shadow-xl w-11/12 mx-auto mt-10 flex flex-col items-start gap-4"}>
                    <p className={"text-left text-2xl sm:text-4xl"}> Nothing currently playing... </p>
                    <p className={"text-left text-xl sm:text-2xl"}>
                        Go to <span className={dark? "text-dark-primary underline" : "text-primary underline"}><Link to="/library">library</Link></span> to select something to play
                    </p>
                </div>
            </div>

            {/* Time selector */}
            <div className={(timeSelector === null ? "hidden" : "absolute top-0 left-0 w-full h-full z-10")}>
                <div className={dark ? "sticky top-10 mx-auto bg-dark-surface p-5 rounded-lg shadow-2xl shadow-dark-shadow w-fit px-102 min-h-20 max-h-[90vh] h-fit overflow-auto" : "sticky top-10 mx-auto bg-surface p-5 rounded-lg shadow-2xl w-fit px-10 min-h-20 max-h-[90vh] h-fit overflow-auto"}>
                    {timeSelector !== null && (
                        <TimeSelector dark={dark} onCloseClick={() => setTimeSelector(null)} maxMinutes={endTimeMS[0]}
                                      minutes={timeSelector.minutes} seconds={timeSelector.seconds}
                                      onMinutesChange={(minutes) => setTimeSelector({...timeSelector, minutes})}
                                      onSecondsChange={(seconds) => setTimeSelector({...timeSelector, seconds})}
                                      onSubmit={() => seek.mutate(parseInt(timeSelector.minutes) * 60 + (parseInt(timeSelector.seconds) + 1))}/>
                    )}
                </div>
            </div>
        </div>
    )
}

export default HomePage;
