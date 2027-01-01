<script lang="ts">
    import type { ClassValue } from "svelte/elements";
    import Blocks from "./Blocks.svelte";
    import Columns from "./Columns.svelte";
    import CopyLink from "./CopyLink.svelte";
    import Count from "./Count.svelte";
    import Figure from "./Figure.svelte";
    import Runs from "./Runs.svelte";
    import { frameOf } from "./content/embeds.ts";
    import { boxStyle } from "./content/palette.ts";
    import { isLinked, toneOf, type Shown } from "./content/present.ts";
    import type { FigureData, Mark } from "./content/types.ts";
    import { countIn } from "./content/values.ts";
    import { inOwnColors } from "./own-colors.svelte.ts";
    import { plainText } from "./content/runs.ts";
    import Widget from "./widgets/Widget.svelte";

    interface Props {
        blocks: Shown[];
        /** Name of the page, which a video or a website inside it takes. */
        title: string;
        /** Returns the address of one cube. */
        addressOf: (id: string) => string;
        /** Where a picture is, with its size when that is known before it loads. */
        pictureOf?: (file: string) => { src: string; width?: number; height?: number } | undefined;
        /** Whether large numbers count up from 0. */
        counts?: boolean;
    }

    let { blocks, title, addressOf, pictureOf, counts = false }: Props = $props();

    /** Several cases below each other are looked through, while a cube alone and cubes without moves are pictures. */
    const isList = (figures: FigureData[]): boolean =>
        figures.length > 1 && figures.some(({ algs }) => algs.length) && !figures.some(({ frame }) => frame);
</script>

{#each blocks as block}
    {#if block.type === "heading" && block.level === 1}
        <h1 id="page-title" class={block.align} tabindex="-1"><Runs runs={block.runs} isStill /></h1>
    {:else if block.type === "heading"}
        {const leads = $derived(isLinked(block.runs))}
        <svelte:element
            this={`h${block.level}`}
            id={block.id}
            class={[block.align, { linked: leads }]}
            aria-label={leads ? undefined : inOwnColors(plainText(block.runs))}
            tabindex="-1"
        >
            <Runs runs={block.runs} isStill />
            {#if !leads}<CopyLink address={addressOf(block.id)} />{/if}
        </svelte:element>
    {:else if block.type === "paragraph"}
        <p class={block.align}><Runs runs={block.runs} /></p>
    {:else if block.type === "line"}
        {const count = $derived(counts && block.look === "big" ? countIn(block.runs) : undefined)}
        <!-- Only a link can lead the focus here, never the Tab key. -->
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <p
            id={block.id}
            class={[block.look, block.align]}
            style:--tone={block.look === "badge" ? toneOf(block.runs) : undefined}
            tabindex={block.id ? -1 : undefined}
        >
            {#if count === undefined}
                <Runs runs={block.runs} />
            {:else}
                <Count text={plainText(block.runs)} target={count} />
            {/if}
            {#if block.id}<CopyLink address={addressOf(block.id)} />{/if}
        </p>
    {:else if block.type === "result"}
        <p class="result" style={boxStyle(block.color)}><Runs runs={block.runs} /></p>
    {:else if block.type === "moves" || block.type === "note"}
        <div class={block.type} style={boxStyle(block.color)}>
            {#each block.lines as line}<div><Runs runs={line} /></div>{/each}
        </div>
    {:else if block.type === "outline"}
        <svelte:element this={block.ordered ? "ol" : "ul"} start={block.start}>
            {#each block.items as item}
                <li>
                    <Runs runs={item.runs} />
                    {#if "children" in item}
                        <svelte:element this={item.children.ordered ? "ol" : "ul"}>
                            {#each item.children.items as child}<li><Runs runs={child} /></li>{/each}
                        </svelte:element>
                    {/if}
                </li>
            {/each}
        </svelte:element>
    {:else if block.type === "list"}
        <svelte:element this={block.ordered ? "ol" : "ul"} start={block.start}>
            {#each block.items as item}<li><Runs runs={item} /></li>{/each}
        </svelte:element>
    {:else if block.type === "image"}
        {#if block.caption}
            <figure class={["picture", block.align, block.mark]}>
                {@render photo(block)}
                <figcaption class="caption">{block.caption}</figcaption>
            </figure>
        {:else}
            {@render photo(block, [block.align, block.mark])}
        {/if}
    {:else if block.type === "embed"}
        {#if block.caption}
            <figure class={["frame", block.mark]}>
                {@render embed(block.src)}
                <figcaption class="caption">{block.caption}</figcaption>
            </figure>
        {:else}
            {@render embed(block.src, block.mark)}
        {/if}
    {:else if block.type === "gallery"}
        {const isRow = $derived(isList(block.figures))}
        <div class={["gallery", { alone: block.figures.length === 1, cases: isRow }]}>
            {#each block.figures as figure (figure.id)}
                <Figure {figure} address={addressOf(figure.id)} {isRow} />
            {/each}
        </div>
    {:else if block.type === "widget"}
        <Widget widget={block} mark={block.mark} />
    {:else if block.type === "columns"}
        <Columns columns={block}>
            {#snippet children(blocks)}
                <Blocks {blocks} {title} {addressOf} {pictureOf} counts={block.motion?.counts} />
            {/snippet}
        </Columns>
    {/if}
{/each}

{#snippet photo({ file, alt, size }: Extract<Shown, { type: "image" }>, place?: ClassValue)}
    {const picture = $derived(pictureOf?.(file))}
    <!-- Named one by one, since Svelte adds a script to a picture with a spread that the policy refuses. -->
    <img
        class={["photo", size, place]}
        src={picture?.src}
        width={picture?.width}
        height={picture?.height}
        alt={alt ?? ""}
        loading="lazy"
    />
{/snippet}

{#snippet embed(src: string, mark?: Mark)}
    {const frame = $derived(frameOf(src))}
    <!-- Named one by one for the same reason, with the limits before the address. -->
    <iframe
        class={[frame.class, mark]}
        title={frame.title ?? title}
        sandbox={frame.sandbox}
        src={frame.src}
        loading="lazy"
        allowfullscreen
    ></iframe>
{/snippet}

<style lang="scss">
    @use "page" as *;

    @include page-text;

    figure {
        margin-inline: 0;
    }

    // A heading has a line of its own above it, so the one over the first row would box it in.
    // Clips a pixel more than the line, which can lie between two.
    :is(h2, h3, h4) + .gallery {
        clip-path: inset(2px -100vmax -100vmax);
    }
</style>
