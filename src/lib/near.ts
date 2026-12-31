import type { Attachment } from "svelte/attachments";

/** How far outside the window something is built, so that even a fast reader finds it ready. */
const MARGIN = "800px";

/** Calls as soon as an element comes near the window, or when the page is about to be printed. */
export const whenNear =
    (build: (isPrinted: boolean) => void): Attachment =>
    (element) => {
        const observer = new IntersectionObserver(
            (entries) => {
                if (entries.some(({ isIntersecting }) => isIntersecting)) {
                    build(false);
                }
            },
            { rootMargin: MARGIN },
        );

        const print = () => build(true);

        observer.observe(element);
        addEventListener("beforeprint", print);

        return () => {
            observer.disconnect();
            removeEventListener("beforeprint", print);
        };
    };
