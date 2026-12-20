import { FaCalendarAlt, FaSearch } from "react-icons/fa";
import { LuSettings2 } from "react-icons/lu";
import { IoLanguageSharp } from "react-icons/io5";
import { useState } from 'react';
import { useNavigate } from "@tanstack/react-router";
import { useInfiniteQuery } from "@tanstack/react-query";
import { FaXmark } from "react-icons/fa6";
import { Accordion, AccordionDetails, AccordionSummary } from "@mui/material";
import { MdExpandMore, MdOutlineSubtitles } from "react-icons/md";
import { isCollection, type ApiCollection, type ApiItem, type ApiLibraryEntry } from "@remotetv/shared/client";
import { collectionImgUrl, itemImgUrl } from "../api/client";
import { usePlayById } from "../api/mutations";
import { libraryQuery } from "../api/queries";
import { formatEpisodeString, parseMediaFilename } from "../lib/format";
import { useDebounced, useLoadMore } from "../lib/hooks";
import { useErrorMessage, useUi } from "../lib/ui";


/** Card metadata for a library entry (collections use their global info, falling back to the first item). */
const describeEntry = (media: ApiLibraryEntry) => {
    if (isCollection(media)) {
        const first = media.items[0]?.[0]
        return {
            image: media.global_img !== undefined ? `url(${collectionImgUrl(media.id)})` : (first?.img === undefined ? undefined : `url(${itemImgUrl(first.id)})`),
            release: media.global_release || first?.release,
            quality: media.global_quality || first?.quality,
            language: media.global_language || first?.language,
            details: media.global_text || first?.text,
            hasSub: first?.sub !== undefined,
        }
    }
    return {
        image: media.item.img === undefined ? undefined : `url(${itemImgUrl(media.item.id)})`,
        release: media.item.release,
        quality: media.item.quality,
        language: media.item.language,
        details: media.item.text,
        hasSub: media.item.sub !== undefined,
    }
}


const LibraryPage = () => {
    const {dark} = useUi()
    const navigate = useNavigate()
    const [filter, setFilter] = useState('')
    // Search is done by the server; wait for typing to pause before querying
    const search = useDebounced(filter.trim(), 250)
    const {data, isError, isPending, hasNextPage, isFetchingNextPage, fetchNextPage} = useInfiniteQuery(libraryQuery(search))
    useErrorMessage(isError, "Error getting library data from server")
    const lib = data?.pages.flatMap(page => page.entries) ?? []
    const loadMoreRef = useLoadMore({hasNextPage, isFetchingNextPage, fetchNextPage})
    const playById = usePlayById()
    const [collection, setCollection] = useState<ApiCollection | undefined>(undefined)

    const play = (itemId: number) => playById.mutate(itemId, {onSuccess: () => void navigate({to: "/"})})

    function group_to_divlist(group: ApiItem[], group_index: number) {
        if (collection === undefined) return []
        const divlist = []
        for (const [i, item] of group.entries()) {
            const onClickFun = () => play(item.id)
            divlist.push(<button className={item.text === undefined ? (dark ? "bg-dark-primary text-dark-primary-on border-b-2 border-dark-primary-on p-2 col-span-3" : "bg-primary text-primary-on border-b-2 border-primary-on p-2 col-span-3") : (dark ? "bg-dark-primary text-dark-primary-on border-b-2 border-dark-primary-on p-2" : "bg-primary text-primary-on border-b-2 border-primary-on p-2")} key={`${i}-0`} onClick={onClickFun}>{formatEpisodeString(collection.item_labels[group_index]?.[i] ?? "", item.episode_name)}</button>)
            if (item.text !== undefined) {divlist.push(<button key={`${i}-1`} className={"text-left col-span-2 p-2"} onClick={onClickFun}>{item.text}</button>)}
        }
        return divlist
    }

    return (
        <div>
            {/* Search box */}
            <div className={"flex flex-row w-full justify-center items-center mt-4"}>
                <FaSearch className={dark ? "mx-2 w-5 h-5 fill-dark-surface-on" : "mx-2 w-5 h-5"} />
                <input className={dark ? "bg-dark-surface h-8 text-lg text-dark-surface-on p-2" : "h-8 text-lg p-2"} value={filter} onChange={e => setFilter(e.target.value)} type={"text"} placeholder={"Search library"}/>
            </div>

            {/* Project boxes div */}
            <div className="flex flex-wrap mt-4 justify-center">
                {(lib.length === 0) ? (<div className={dark ? "text-dark-surface-on" : "text-surface-on"}>
                    {isPending ? "Loading..." : search === '' ? "Nothing here yet." : "No matches."}
                </div>) : lib.map(media => {
                    const parsedName = parseMediaFilename(media.name)
                    const name = parsedName.name

                    // Metadata depending on collection (use first group/item) or single, with more info from filename
                    const {image, language, details, hasSub, ...meta} = describeEntry(media)
                    const release = meta.release ?? parsedName.release
                    const quality = meta.quality ?? parsedName.quality

                    const box_style = `flex flex-col my-3 sm:mx-4 bg-cover bg-center bg-no-repeat w-[90%] sm:w-1/5 shadow-2xl ${dark ? "shadow-dark-shadow" : ""} rounded`

                    return(<div key={`${isCollection(media) ? 'c' : 's'}${media.id}`} style={{backgroundImage: image}} className={box_style}>

                        <div className={dark ? "flex flex-row justify-evenly m-5 bg-dark-surface-trans h-full max-h-72" : "flex flex-row justify-evenly m-5 bg-surface-trans h-full max-h-72"}>

                            {/* Media name and details */}
                            <div className={"overflow-auto flex flex-col w-full h-full"}>
                                <strong className={dark ? "text-3xl text-left h-fit text-dark-surface-on" : "text-3xl text-left h-fit text-surface-on"}>{name}</strong>
                                <strong className={dark ? "text-dark-surface-on h-fit text-left p-2" : "text-surface-on h-fit text-left p-2"}>{details}</strong>
                            </div>

                            {/* Release, quality, language, and subs */}
                            <div className={dark ? "flex flex-col h-full w-fit text-lg ml-2 overflow-clip text-dark-surface-on" : "flex flex-col h-full w-fit text-lg ml-2 overflow-clip text-surface-on"}>
                                <div className={release === undefined ? "hidden" : "w-[67px] h-8 flex flex-row items-center"}>
                                    <FaCalendarAlt className={"w-4 h-4"} />
                                    <p className={"w-full h-full overflow-hidden whitespace-nowrap text-clip text-left"}>&nbsp; {release}</p>
                                </div>
                                <div className={quality === undefined ? "hidden" : "w-[67px] h-8 flex flex-row items-center"}>
                                    <LuSettings2 className={"w-4 h-4"} />
                                    <p className={"w-full h-full overflow-hidden whitespace-nowrap text-clip text-left"}>&nbsp; {quality}</p>
                                </div>
                                <div className={language === undefined ? "hidden" : "w-[67px] h-8 flex flex-row items-center"}>
                                    <IoLanguageSharp className={"w-4 h-4"} />
                                    <p className={"w-full h-full overflow-hidden whitespace-nowrap text-clip text-left"}>&nbsp; {language}</p>
                                </div>
                                <div className={!hasSub ? "hidden" : "w-[67px] h-8 flex flex-row items-center"}>
                                    <MdOutlineSubtitles className={"w-4 h-4"} />
                                    <p className={"w-full h-full overflow-hidden whitespace-nowrap text-clip text-left"}>&nbsp; subs</p>
                                </div>
                            </div>
                        </div>

                        {/* Button for single (play) or collection (select to play) */}
                        <div className={"h-fit w-full mt-auto mb-2 pr-5"}>
                            <button onClick={
                                    isCollection(media) ?
                                    (() => setCollection(media)) :
                                    (() => play(media.item.id))}
                                    className={dark ? "bg-dark-primary-container w-fit my-2 p-3 text-lg text-dark-primary-container-on rounded drop-shadow-2xl" : "bg-primary-container w-fit my-2 p-3 text-lg text-primary-container-on rounded drop-shadow-2xl"}>
                                <p className={!isCollection(media) ? "hidden" : ""}>Select to play</p>
                                <p className={isCollection(media) ? "hidden" : ""}>Play from Start</p>
                            </button>
                        </div>
                    </div>
                )}
                )}
            </div>

            {/* Infinite scroll: the next page loads when this comes near the viewport */}
            <div ref={loadMoreRef} className={dark ? "text-center my-4 text-dark-surface-on" : "text-center my-4 text-surface-on"}>
                {isFetchingNextPage ? "Loading more..." : ""}
            </div>

            {/* Collection selector */}
            <div className={(collection === undefined ? "hidden" : "absolute top-0 left-0 w-full h-full")}>
                <div className={dark ? "sticky top-10 mx-auto bg-dark-surface p-5 rounded-lg shadow-2xl shadow-dark-shadow w-5/6 sm:w-1/3 min-h-20 max-h-[90vh] h-fit overflow-auto" : "sticky top-10 mx-auto bg-surface p-5 rounded-lg shadow-2xl w-5/6 sm:w-1/3 min-h-20 max-h-[90vh] h-fit overflow-auto"}>
                    {/* Close selector */}
                    <div className={"w-7 h-7 mb-5"}>
                        <button onClick={() => setCollection(undefined)}>
                            <FaXmark className={dark ? "fill-dark-primary w-7 h-7" : "fill-primary w-7 h-7"}/>
                        </button>
                    </div>
                    {/* Selector */}
                    <div className={"flex flex-col overflow-scroll"}>
                        {(collection === undefined) ? "" : collection.items.map((group, group_index) => (
                            // Group accordion
                            <Accordion key={group_index}>
                                <AccordionSummary expandIcon={<MdExpandMore
                                    className={dark ? "fill-dark-surface-on" : "fill-surface-on"}/>}
                                                  aria-controls="panel1-content" id="panel1-header"
                                                  style={dark ? {backgroundColor: "#141218"} : {backgroundColor: "#FEF7FF"}}>
                                    <button className={dark ? "text-dark-surface-on" : "text-surface-on"}>{`${collection.group_labels[group_index]}`}</button>
                                </AccordionSummary>
                                <AccordionDetails className={dark ? "bg-dark-surface text-dark-surface-on" : "bg-surface text-surface-on"}>
                                    <div className={"grid grid-cols-3 "}>
                                        {group_to_divlist(group, group_index)}
                                    </div>
                                </AccordionDetails>
                            </Accordion>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    )
}

export default LibraryPage;
