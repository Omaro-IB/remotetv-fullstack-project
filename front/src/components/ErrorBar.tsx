import { useUi } from '../lib/ui'

const ErrorBar = () => {
    const { dark, errorMessage } = useUi()
    if (errorMessage === '') return null
    return (
        <div className={dark ? "bg-dark-error-container text-dark-error-container-on" : "bg-error-container text-error-container-on"}>
            <p className={"text-lg sm:text-3xl py-4"}>{errorMessage}</p>
        </div>
    )
}

export default ErrorBar
