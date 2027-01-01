<script lang="ts">
    import Figure from "../lib/Figure.svelte";
    import type { FigureData } from "../lib/content/types.ts";
    import { i18n } from "../lib/i18n.svelte.ts";
    import { draftOf, figureOf } from "./draft.ts";
    import type { CubeBlock } from "./shared/lessons.ts";
    import { say } from "./messages.ts";
    import { isUnfinished } from "./panel.svelte.ts";

    interface Props {
        cube: CubeBlock;
    }

    let { cube }: Props = $props();

    const isWaiting = $derived(isUnfinished(cube.id, draftOf(cube.fields)));

    const figure = $derived.by((): FigureData => {
        const built = figureOf(cube);
        const title = cube.titles[i18n.locale];

        return { ...built, title: title ? [{ text: title }] : built.title };
    });
</script>

<Figure {figure} />
{#if isWaiting}<p role="status">{say("unfinishedMoves")}</p>{/if}

<style lang="scss">
    p {
        margin: 8px 0 0;
        color: var(--bad);
        font-size: var(--size-small);
        text-align: center;
    }
</style>
