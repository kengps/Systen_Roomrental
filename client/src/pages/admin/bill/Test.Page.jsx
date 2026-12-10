import { useLocation } from "react-router-dom";

const TestPage = () => {
    const { state } = useLocation()


    return (
        <div>Test.Page {state}</div>
    )
}

export default TestPage