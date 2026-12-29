// Runs long work in short pieces, so the page keeps answering between them.

/** Milliseconds of work at a time, short enough to leave room in every frame. */
const SLICE = 8;

/** Lets the browser draw and answer. A timer would add a wait of its own. */
const breathe = (): Promise<void> =>
    new Promise((resolve) => {
        const { port1, port2 } = new MessageChannel();

        port1.onmessage = () => {
            port1.close();
            resolve();
        };

        port2.postMessage(undefined);
    });

/** Returns what the work comes to, or nothing once nobody wants it any more. */
export async function inSlices<Result>(
    work: Generator<void, Result>,
    isWanted: () => boolean,
): Promise<Result | undefined> {
    while (isWanted()) {
        const end = performance.now() + SLICE;

        do {
            const step = work.next();

            if (step.done) {
                return step.value;
            }
        } while (performance.now() < end);

        await breathe();
    }

    return undefined;
}
