import { useEffect, useState } from "react";
import { findSimilarDrafts } from "../services/questions/question.service.js";

export function useSimilarDrafts(title, content, delay = 700) {
    const [matches, setMatches] = useState([]);
    const [isChecking, setIsChecking] = useState(false);


    const text = `${title.trim()}\n${content.trim().slice(0, 300)}`.trim();

    const titleLength = title.trim().length;

    useEffect(() => {
        // Title too short: don't search. The return below hides old results.
        if (titleLength < 10) return;
        const controller = new AbortController();
        const timer = setTimeout(async () => {
            setIsChecking(true);
            const results = await findSimilarDrafts(text, { signal: controller.signal });

            if (!controller.signal.aborted) {
                setMatches(results);
                setIsChecking(false);
            }

        }, delay)
        return () => {
            clearTimeout(timer);

            controller.abort();
        };
    }, [text, titleLength, delay]);
    if (titleLength < 10) return { matches: [], isChecking: false };
    return { matches, isChecking }

}
