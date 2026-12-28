/** Starts keeping opened pages for when there is no internet, where the browser can. */
export function keepPages(): void {
    // The script that keeps them is only made by the build.
    if (process.env.NODE_ENV !== "production") {
        return;
    }

    // Browsers leave it out of pages that are not served safely.
    const { serviceWorker } = navigator as Partial<Navigator>;

    if (!serviceWorker) {
        return;
    }

    // The first page loads before anything can keep its files, so they are asked for once more.
    serviceWorker.addEventListener(
        "controllerchange",
        () => {
            for (const { name } of performance.getEntriesByType("resource")) {
                if (name.startsWith(document.baseURI)) {
                    void fetch(name).catch(() => undefined);
                }
            }
        },
        { once: true },
    );

    // The site works the same without it.
    serviceWorker.register("offline.js").catch(() => undefined);
}
