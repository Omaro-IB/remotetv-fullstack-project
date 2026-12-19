import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRescan } from "../api/mutations";
import { scanStatusQuery } from "../api/queries";
import { useErrorMessage, useUi } from "../lib/ui";
import { MdError, MdWarning } from "react-icons/md";


const TextHighlighter = ({ dark, text, color }: {dark: boolean, text: string, color: "error" | "warning"}) => {
    const first = text.split(']:', 1) + ']:'
    const second = text.substring(first.length)
    const firstStyle = color === "error"
        ? (dark ? "text-dark-surface bg-error" : "bg-error")
        : (dark ? "text-dark-surface bg-warning" : "bg-warning")
    return (
        <p>
            <strong className={firstStyle}>{first}</strong>
            <span>{second}</span>
        </p>
    )
}


const ScanPage = () => {
    const {dark} = useUi()
    const {data, isError, error} = useQuery(scanStatusQuery)
    useErrorMessage(isError, "Error getting scanner status from server")
    if (isError) console.log(error)
    const scanErrors = data?.errors ?? []
    const scanWarnings = data?.warnings ?? []

    const rescan = useRescan()
    const [scanCount, setScanCount] = useState(0);
    const onRescanClick = () => rescan.mutate(undefined, {onSuccess: () => setScanCount(c => c + 1)})

    return (
        <div className={dark ? "text-dark-surface-on" : "text-surface-on"}>
            <div className={"flex flex-1 w-fit mx-auto items-center h-20"}>
                <strong>Click to update library changes: </strong>
                <button className={dark ? "bg-dark-primary-container text-dark-primary-container-on rounded-sm shadow-lg shadow-dark-shadow m-4 p-2" : "bg-primary-container text-primary-container-on rounded-sm shadow-lg m-4 p-2"} onClick={onRescanClick}>Rescan Library</button>
                <p className={scanCount === 0 ? "hidden" : ""}>&nbsp; {`(rescanned ${scanCount} ${scanCount === 1 ? 'time' : 'times'})`}</p>
            </div>

            <div className={scanErrors.length === 0 ? "hidden" : "flex flex-1 w-fit mx-auto items-center"}>
                <MdError className={"mr-2 fill-error"} />
                <h1 className={"text-2xl"}>{"Errors:"}</h1>
            </div>
            <div>
                {scanErrors.map((e, i) => (
                    <div key={i} className={"my-2 mx-5 text-left"}>
                        <TextHighlighter dark={dark} text={e} color={"error"} />  {/*#B3261E*/}
                    </div>
                ))}
            </div>

            <div className={scanWarnings.length === 0 ? "hidden" : "flex flex-1 w-fit mx-auto items-center mt-4"}>
                <MdWarning className={"mr-2 fill-[#EAC272]"} />
                <h1 className={"text-2xl"}>{"Warnings:"}</h1>
            </div>
            <div>
                {scanWarnings.map((w, i) => (
                    <div key={i} className={"my-2 mx-5 text-left"}>
                        <TextHighlighter dark={dark} text={w} color={"warning"} />  {/*#EAC272*/}
                    </div>
                ))}
            </div>
        </div>
    )
}

export default ScanPage;