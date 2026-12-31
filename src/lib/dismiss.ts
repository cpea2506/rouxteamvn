/** Closes a dialog on a press beside it, in browsers that do not read `closedby` themselves. */
export function dismissible(dialog: HTMLDialogElement): (() => void) | undefined {
    if (Object.hasOwn(HTMLDialogElement.prototype, "closedBy")) {
        return undefined;
    }

    let hasStarted = false;

    // The space inside the edge belongs to the dialog too, so its box decides and not the target.
    const isBeside = ({ target, clientX, clientY }: MouseEvent): boolean => {
        const { left, right, top, bottom } = dialog.getBoundingClientRect();

        return target === dialog && (clientX < left || clientX > right || clientY < top || clientY > bottom);
    };

    // Marking text and letting go outside is no press beside the dialog.
    const start = (event: PointerEvent) => (hasStarted = isBeside(event));

    const end = (event: MouseEvent) => {
        if (hasStarted && isBeside(event) && dialog.getAttribute("closedby") === "any") {
            dialog.close();
        }
    };

    dialog.addEventListener("pointerdown", start);
    dialog.addEventListener("click", end);

    return () => {
        dialog.removeEventListener("pointerdown", start);
        dialog.removeEventListener("click", end);
    };
}
