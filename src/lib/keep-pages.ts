function askAgain(): void {
    const loaded = performance.getEntriesByType("resource").map(({ name }) => name);

    for (const file of [location.href, ...loaded].filter((each) => each.startsWith(location.origin))) {
        void fetch(file).catch(() => undefined);
    }
}

/** Asks once more for what the first page has loaded, which came before anything could keep it. */
export function keepFirstPage(): void {
    // Browsers leave it out of pages that are not served safely.
    const { serviceWorker } = navigator as Partial<Navigator>;
    const [entry] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];

    if (!serviceWorker || entry?.workerStart) {
        return;
    }

    // It can take over before or after the site has started.
    if (serviceWorker.controller) {
        askAgain();
    } else {
        serviceWorker.addEventListener("controllerchange", askAgain, { once: true });
    }
}
