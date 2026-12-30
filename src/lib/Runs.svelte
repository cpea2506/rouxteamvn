<script lang="ts">
    import { withStickers } from "./color-words.ts";
    import { shade } from "./content/palette.ts";
    import { stickers } from "./cube/colors.svelte.ts";
    import { facesOf, withSpots } from "./cube/spots.ts";
    import type { Run } from "./content/types.ts";
    import { ownColors } from "./own-colors.svelte.ts";
    import { linkTo } from "./router.svelte.ts";

    interface Props {
        runs: Run[];
        /** Whether the names of places only show their colours, as beside a cube that shows them already. */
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
{#snippet words(text: string, isLinked = false)}{#each withStickers(text, own) as { text: part, sticker }}{#if sticker}<span class="named">{part}<span class="sticker" style:background={sticker}></span></span>{:else}{@render places(part, isLinked)}{/if}{/each}{/snippet}

<!-- prettier-ignore -->
{#snippet places(text: string, isLinked: boolean)}{#each withSpots(text) as { text: part, isSpot }}{#if !isSpot}{part}{:else if isStill || isLinked}<span class="place">{@render letters(part)}</span>{:else}<button type="button" class="place" aria-haspopup="dialog" data-spot={part}>{@render letters(part)}</button>{/if}{/each}{/snippet}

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

    .place {
        letter-spacing: 0.04em;
        white-space: nowrap;
    }

    button {
        display: inline;
        padding: 0;
        border: 0;
        border-radius: 3px;
        background: none;
        color: inherit;
        font: inherit;
        cursor: pointer;
        user-select: text;

        @include hover-capable {
            &:hover {
                background: var(--wash);
            }
        }
    }

    // A small sticker under each letter, drawn as a picture so that a contrast theme keeps it.
    .face {
        padding-bottom: 4px;
        background:
            linear-gradient(var(--face) 0 0) center calc(100% - 1px) / calc(100% - 2px) 3px no-repeat,
            linear-gradient(var(--line-strong) 0 0) center bottom / 100% 5px no-repeat;
    }

    a {
        @include text-link;
    }
</style>
