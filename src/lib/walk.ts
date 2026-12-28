const STEPS: Record<string, (at: number, last: number) => number> = {
    ArrowRight: (at, last) => Math.min(at + 1, last),
    ArrowLeft: (at) => Math.max(at - 1, 0),
    Home: () => 0,
    End: (_, last) => last,
};

/** Walks between the buttons of a row with the arrow keys, which is one stop for the Tab key. */
export function walk(event: KeyboardEvent & { currentTarget: HTMLElement }): void {
    const buttons = [...event.currentTarget.querySelectorAll("button")];
    const next = STEPS[event.key]?.(buttons.indexOf(event.target as HTMLButtonElement), buttons.length - 1);

    if (next !== undefined) {
        event.preventDefault();
        buttons[next]?.focus();
    }
}
