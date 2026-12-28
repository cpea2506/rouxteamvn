<script lang="ts">
    import type { ViewMode } from "../lib/content/types.ts";
    import type { CubeDraft } from "./draft.ts";
    import { say } from "./messages.ts";

    interface Props {
        draft: CubeDraft;
        /** How the cube is drawn now, which a still picture keeps. */
        mode: ViewMode;
        onchange: (changes: Partial<CubeDraft>) => void;
    }

    let { draft, mode, onchange }: Props = $props();
</script>

<section>
    <h2>{say("playback")}</h2>
    <label class="check">
        <input
            type="checkbox"
            bind:checked={() => Boolean(draft.still), (isStill) => onchange({ still: isStill ? mode : null })}
        />
        {say("still")}
    </label>
    {#if draft.algs.length && !draft.still}
        <label class="check">
            <input type="checkbox" bind:checked={() => draft.plays, (plays) => onchange({ plays })} />
            {say("plays")}
        </label>
        {#if draft.plays}
            <label class="check">
                <input type="checkbox" bind:checked={() => draft.loops, (loops) => onchange({ loops })} />
                {say("loops")}
            </label>
        {/if}
    {/if}
</section>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    @include section;

    section {
        padding-top: 20px;
        border-top: 1px solid var(--line);
    }

    .check {
        @include check;
    }
</style>
