/** Share of the window above which a heading has been reached. */
const READING_LINE = 0.35;

/** Reports the heading being read, and again each time it changes, until the returned function runs. */
export function watchParts(ids: string[], onread: (id: string) => void): () => void {
    const elements = ids.flatMap((id) => document.getElementById(id) ?? []);

    const report = () => {
        // The page has gone, and the next one is not there yet.
        if (!elements[0]?.isConnected) {
            return;
        }

        const line = innerHeight * READING_LINE + 1;
        const isAtEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 2;

        // A jump moves the focus to its heading, which counts even with the next one close below.
        const jumped = elements.find((each) => each === document.activeElement);
        const top = jumped?.getBoundingClientRect().top ?? -1;
        const isThere = top >= 0 && (top <= line || (isAtEnd && top < innerHeight));

        onread((isThere ? jumped : elements.findLast((each) => each.getBoundingClientRect().top <= line))?.id ?? "");
    };

    // Everything above the line counts as seen, so a heading reports each time it crosses the line.
    const crossing = new IntersectionObserver(report, {
        rootMargin: `999999px 0px -${(1 - READING_LINE) * 100}% 0px`,
    });

    const leaving = new IntersectionObserver(report);

    for (const element of elements) {
        crossing.observe(element);
        leaving.observe(element);
    }

    document.addEventListener("focusin", report);

    return () => {
        crossing.disconnect();
        leaving.disconnect();
        document.removeEventListener("focusin", report);
    };
}
