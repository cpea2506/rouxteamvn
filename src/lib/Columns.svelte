<script lang="ts">
    import { flushSync, onMount, type Snippet } from "svelte";
    import { columnsClass, columnsStyle, rowClasses } from "./content/figures.ts";
    import { toneOf, type Shown } from "./content/present.ts";
    import { t } from "./i18n.svelte.ts";
    import { playArrival } from "./motion.ts";

    interface Props {
        columns: Extract<Shown, { type: "columns" }>;
        children: Snippet<[blocks: Shown[]]>;
    }

    let { columns: block, children }: Props = $props();

    /** The step whose picture is shown. */
    let chosen = $state(0);

    const isSteps = $derived(block.order === "steps");

    let row = $state<HTMLElement>();

    // Once for each visit, since a change of language must not play it again.
    onMount(() => (row && block.motion ? playArrival(row, block.motion) : undefined));

    /** Keeps the pressed step where it is, since on a phone the picture above it closes. */
    function choose(i: number, step: HTMLElement): void {
        // Selecting the text of a step ends with a press on it, which is not meant to choose the step.
        if (i === chosen || getSelection()?.toString()) {
            return;
        }

        const { top } = step.getBoundingClientRect();

        flushSync(() => (chosen = i));
        scrollBy({ top: step.getBoundingClientRect().top - top, behavior: "instant" });
    }

    const toneIn = (blocks: Shown[]) => toneOf(blocks.find((each) => each.type === "heading")?.runs);
</script>

<div class={[columnsClass(block), block.mark]}>
    <div class={rowClasses(block.widths)} style={columnsStyle(block)} bind:this={row}>
        {#each block.columns as { blocks }, i}
            {#if isSteps}
                <!-- The number is the button for keyboards, and a press anywhere in the step does the same. -->
                <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
                <div
                    class={["column", "step", { active: i === chosen }]}
                    style:--tone={toneIn(blocks)}
                    onclick={({ currentTarget }) => choose(i, currentTarget)}
                >
                    <button
                        type="button"
                        class="choose"
                        aria-label={t("step", { n: i + 1 })}
                        aria-pressed={i === chosen}
                    ></button>
                    {@render children(blocks)}
                </div>
            {:else}
                <div class="column">{@render children(blocks)}</div>
            {/if}
        {/each}
    </div>
</div>

<style lang="scss">
    @use "mixins" as *;
    @use "page" as *;

    :global {
        // The editor draws its own, which stand below each other at other widths.
        @include page-columns($columns: ".columns:where(:not(.ProseMirror > *))");
    }

    .step:not(.active) {
        cursor: pointer;

        @include nudged(8px, "&::before, > :global(:not(.gallery, .photo, .picture, .buttons, .choose))");
    }

    // A column with one title that leads somewhere can be pressed anywhere, apart from its other links.
    :is(.card, .lined, .rows) .column:not(:has(:global(.linked ~ .linked))) {
        > :global(.linked a)::before {
            content: "";
            position: absolute;
            inset: 0;
            border-radius: inherit;
        }

        > :global(:not(.linked) a) {
            position: relative;
        }
    }

    .rows .column:has(> :global(.linked)) {
        @include nudged(8px, "> :global(*)");
    }

    :is(.card, .lined) .column:has(> :global(.linked)) {
        @include pressable;

        @include precise-pointer {
            &:hover {
                background: color-mix(in srgb, var(--wash), var(--ink) 5%);
            }
        }
    }

    // Lies over the number, which the styles shared with the editor draw.
    .step > .choose {
        grid-area: 1 / 1;
        align-self: start;
        height: $finger;
        padding: 0;
        border: 0;
        border-radius: var(--radius-lg);
        background: none;
        cursor: inherit;
    }
</style>
