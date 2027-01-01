<script lang="ts">
    import { withStickers } from "./color-words.ts";
    import { shade } from "./content/palette.ts";
    import { stickers } from "./cube/colors.svelte.ts";
    import { withMoves, withMoveSets } from "./cube/notation.ts";
    import { facesOf, withSpots } from "./cube/spots.ts";
    import type { Run } from "./content/types.ts";
    import { ownColors } from "./own-colors.svelte.ts";
    import { linkTo } from "./router.svelte.ts";

    interface Props {
        runs: Run[];
        /** Whether names of places and moves cannot be pressed, as in a heading or beside a cube that has them already. */
        isStill?: boolean;
    }

    let { runs, isStill = false }: Props = $props();

    const own = $derived(ownColors());

    const NBSP = "\u00a0";

    // Authors aligned columns with tabs, which HTML would otherwise collapse into a single space.
    // A space before a closing bracket is also unbreakable, or the bracket wraps alone on a line.
    function show(text: string, next = ""): string {
        const tail = /^[)\]}]/.test(next) ? text.replace(/\s+$/, NBSP) : text;

        return tail
            .replaceAll("\t", NBSP.repeat(4))
            .replace(/\s+(?=[)\]}])/g, NBSP)
            .replace(/([([{])\s+/g, `$1${NBSP}`);
    }

    const textAt = (index: number) => show(runs[index]?.text ?? "", runs[index + 1]?.text);

    /** Returns the attributes of a link readers can follow, which an unpublished document is not. */
    function linkOf({ href = "" }: Run) {
        const isShown = /^(https?:\/\/|\/(?!\/))/.test(href) && !href.includes("docs.google.com");

        return isShown ? linkTo(href) : undefined;
    }
</script>

<!-- Google Sites underlines every link, so underline without a target is dropped, not copied. -->
<!-- Whitespace inside inline elements is visible text, so keep this block's formatting as is. -->
<!-- prettier-ignore -->
{#snippet words(text: string, isLinked = false)}{#each withStickers(text, own) as { text: part, sticker }}{#if sticker}<span class="named">{part}<span class="sticker" style:background={sticker}></span></span>{:else}{@render sets(part, isLinked)}{/if}{/each}{/snippet}

<!-- prettier-ignore -->
{#snippet sets(text: string, isLinked: boolean)}{#each withMoveSets(text) as { text: part, moves }}{#if moves}<span class="set">{#each moves as move, i}{i ? " " : ""}{#if isStill || isLinked}<span class="key">{move}</span>{:else}<button type="button" class="key" aria-haspopup="dialog" data-move={move}>{move}</button>{/if}{/each}</span>{:else}{@render played(part, isLinked)}{/if}{/each}{/snippet}

<!-- No button element, since a drag that begins on one selects nothing, and readers copy algorithms. -->
<!-- prettier-ignore -->
{#snippet played(text: string, isLinked: boolean)}{#each withMoves(text) as { text: part, isMove, isFirst }}{#if !isMove}{@render places(part, isLinked)}{:else if isStill || isLinked}{part}{:else}<span role="button" class="move" tabindex={isFirst ? 0 : -1} aria-haspopup="dialog" data-move={part}>{part}</span>{/if}{/each}{/snippet}

<!-- prettier-ignore -->
{#snippet places(text: string, isLinked: boolean)}{#each withSpots(text) as { text: part, isSpot }}{#if !isSpot || isStill || isLinked || !stickers.hasPlaces}{part}{:else}<button type="button" class="place" aria-haspopup="dialog" data-spot={part}>{@render letters(part)}</button>{/if}{/each}{/snippet}

<!-- prettier-ignore -->
{#snippet letters(name: string)}{#each facesOf(name) as face}<span class="face" style:--face={stickers.colors[face]}>{face}</span>{/each}{/snippet}

<!-- prettier-ignore -->
{#snippet piece(run: Run, i: number)}{const link = $derived(linkOf(run))}{#if link}<a {...link} class={{ bold: run.bold, italic: run.italic }} style:color={shade(run.color)}>{@render words(textAt(i), true)}</a>{:else if run.bold || run.italic || shade(run.color)}<svelte:element this={run.bold ? "strong" : run.italic ? "em" : "span"} class={{ bold: run.bold, italic: run.italic }} style:color={shade(run.color)}>{@render words(textAt(i))}</svelte:element>{:else}{@render words(textAt(i))}{/if}{/snippet}

<!-- prettier-ignore -->
{#each runs as run, i}{#if run.mark}<svelte:element this={run.mark === "added" ? "ins" : "del"}>{@render piece(run, i)}</svelte:element>{:else}{@render piece(run, i)}{/if}{/each}

<style lang="scss">
    @use "mixins" as *;

    .bold {
        font-weight: 600;
    }

    .italic {
        font-style: italic;
    }

    .named {
        white-space: nowrap;
    }

    .sticker {
        display: inline-block;
        width: 0.7em;
        height: 0.7em;
        margin-left: 0.2em;
        border: 1px solid var(--line-strong);
        border-radius: 3px;

        // The colour is what it says, also in a contrast theme.
        forced-color-adjust: none;
    }

    .place,
    .move {
        white-space: nowrap;
    }

    button {
        display: inline;
        padding: 0;
        border: 0;
        background: none;
        color: inherit;
        font: inherit;
        user-select: text;
    }

    button,
    .move {
        border-radius: 3px;
        cursor: pointer;

        @include hover-capable {
            &:hover {
                background: var(--wash);
            }
        }
    }

    .set {
        white-space: nowrap;
    }

    // Apart from each other, since moves in a row would read as an algorithm.
    .key {
        display: inline-block;
        min-width: 1.6em;
        padding: 0 0.35em;
        border: 1px solid var(--line-strong);
        border-radius: var(--radius-small);
        background: var(--wash);
        font: 600 0.88em / 1.5 var(--font-mono);
        text-align: center;

        // Easier to hit from above and below, where the line beside it has no key.
        @include touch {
            position: relative;
            min-width: 32px;

            &:is(button)::after {
                content: "";
                position: absolute;
                inset: -8px 0;
            }
        }

        @include hover-capable {
            &:is(button):hover {
                border-color: var(--ink);
            }
        }
    }

    .face {
        @include face-letter;
    }

    a {
        @include text-link;
    }
</style>
