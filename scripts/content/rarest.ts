// Works out the rarest scrambles of the trainers, which would take a browser seconds.
import { flat } from "../../src/lib/content/figures.ts";
import type { PageBundle } from "../../src/lib/content/translations.ts";
import type { SolvingGoal } from "../../src/lib/content/widgets.ts";
import { goalOf, type Rarest } from "../../src/lib/solving/goal.ts";
import { rarestOf } from "../../src/lib/solving/search.ts";

const known = new Map<string, Rarest | undefined>();

function rarestIn(of: SolvingGoal): Rarest | undefined {
    const goal = goalOf(of);

    if (!goal) {
        return undefined;
    }

    const key = `${goal.id} ${of.most}`;

    if (!known.has(key)) {
        const work = rarestOf(goal, of.most);
        let step = work.next();

        while (!step.done) {
            step = work.next();
        }

        known.set(key, step.value);
    }

    return known.get(key);
}

/** Gives the goals of a page and its translations the arrangements of their hardest level. */
export function addRarest({ page, translations }: PageBundle): void {
    const blocks = [...flat(page.blocks), ...Object.values(translations).flatMap((each) => flat(each.blocks))];

    for (const block of blocks) {
        if (block.type === "widget" && block.kind === "solving") {
            block.data = { goals: block.data.goals.map((goal) => ({ ...goal, rarest: rarestIn(goal) })) };
        }
    }
}
