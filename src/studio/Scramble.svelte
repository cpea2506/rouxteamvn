<script lang="ts">
    import { onMount, untrack } from "svelte";
    import { parseAlg } from "../lib/cube/notation.ts";
    import GrowingField from "./GrowingField.svelte";
    import { MAX_ALG, strayMove, tidyAlg, type CubeDraft } from "./draft.ts";
    import { say } from "./messages.ts";
    import { unfinished } from "./panel.svelte.ts";

    interface Props {
        /** The cube these moves belong to. */
        id: string;
        draft: CubeDraft;
        onchange: (changes: Partial<CubeDraft>) => void;
    }

    let { id, draft, onchange }: Props = $props();

    // The cube is gone from the props by the time its fields are taken away.
    const own = untrack(() => id);

    const writtenAs = (scramble: string) => ({ text: scramble, scramble, settled: scramble });

    /** The moves as typed, which may hold a mistake while the cube has them as they were before. */
    let written = $state.raw(untrack(() => unfinished.scrambles[own] ?? writtenAs(draft.scramble)));

    // Undo changes the cube from outside, whose moves then count again.
    const typed = $derived(written.scramble === draft.scramble ? written.text : draft.scramble);

    const isAlg = (text: string): boolean => {
        try {
            return Boolean(parseAlg(text, draft.size));
        } catch {
            return false;
        }
    };

    const isBad = $derived(!isAlg(tidyAlg(typed, draft.size)));

    onMount(() => {
        delete unfinished.scrambles[own];

        return () => {
            if (isBad) {
                unfinished.scrambles[own] = written;
            }
        };
    });

    function type(text: string): void {
        const tidy = tidyAlg(text, draft.size);
        const { settled } = written.scramble === draft.scramble ? written : writtenAs(draft.scramble);
        // What was right up to a mistake is only the beginning of a scramble.
        const scramble = isAlg(tidy) ? tidy : settled;

        if (scramble !== draft.scramble) {
            onchange({ scramble });
        }

        written = { text, scramble: draft.scramble, settled };
    }
</script>

<section>
    <label class="moves">
        <span class={{ bad: isBad }}>{say("scramble")}</span>
        <GrowingField
            isAlg
            maxlength={MAX_ALG}
            autocapitalize="off"
            spellcheck="false"
            aria-invalid={isBad}
            bind:value={() => typed, type}
            onblur={() => {
                if (!isBad) {
                    written = writtenAs(draft.scramble);
                }
            }}
        />
    </label>
    {#if isBad}
        {const move = $derived(strayMove(typed, draft.size))}
        <p role="status">{move ? say("unknownMove", { move }) : say("problemScramble")}</p>
    {:else if draft.scramble}
        <label class="check">
            <input
                type="checkbox"
                bind:checked={() => draft.showsScramble, (showsScramble) => onchange({ showsScramble })}
            />
            {say("showScramble")}
        </label>
    {/if}
</section>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    section {
        display: grid;
        gap: 4px;
    }

    .moves {
        @include beside;
    }

    .check {
        @include check;
    }

    // As high as the switch it takes the place of, so the text below stays.
    p {
        display: flex;
        align-items: center;
        min-height: 36px;
        margin: 0;
        color: var(--bad);
        font-size: var(--size-small);
        line-height: var(--leading-control);
    }
</style>
