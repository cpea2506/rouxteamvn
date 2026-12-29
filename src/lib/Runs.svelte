<script lang="ts">
    import { withStickers } from "./color-words.ts";
    import { shade } from "./content/palette.ts";
    import type { Run } from "./content/types.ts";
    import { stickers } from "./cube/colors.svelte.ts";
    import { t } from "./i18n.svelte.ts";
    import { linkTo } from "./router.svelte.ts";

    interface Props {
        runs: Run[];
    }

    let { runs }: Props = $props();

    const own = $derived(new Map(stickers.changed.map((face) => [t(`color${face}`), stickers.colors[face]])));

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
{#snippet words(text: string)}{#each withStickers(text, own) as { text: part, sticker }}{#if sticker}<span class="named">{part}<span class="sticker" style:background={sticker}></span></span>{:else}{part}{/if}{/each}{/snippet}

<!-- prettier-ignore -->
{#snippet piece(run: Run, i: number)}{const link = $derived(linkOf(run))}{#if link}<a {...link} class={{ bold: run.bold, italic: run.italic }} style:color={shade(run.color)}>{@render words(textAt(i))}</a>{:else if run.bold || run.italic || shade(run.color)}<svelte:element this={run.bold ? "strong" : run.italic ? "em" : "span"} class={{ bold: run.bold, italic: run.italic }} style:color={shade(run.color)}>{@render words(textAt(i))}</svelte:element>{:else}{@render words(textAt(i))}{/if}{/snippet}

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

    a {
        @include text-link;
    }
</style>
