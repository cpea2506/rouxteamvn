<script lang="ts">
    import CubeView from "./CubeView.svelte";
    import { stickers } from "./cube/colors.svelte.ts";
    import { cubeWith, facesOf, viewOf } from "./cube/spots.ts";
    import { t } from "./i18n.svelte.ts";
    import { route } from "./router.svelte.ts";

    /** What browsers take already and the types of TypeScript 5 do not know yet. */
    interface Opener {
        showPopover(options: { source: HTMLElement }): void;
    }

    const ANCHOR = "anchor-name";

    let panel = $state<HTMLDivElement>();
    let name = $state("");
    let trigger: HTMLElement | undefined;
    /** Whether the cube was there as the press began, which closes it before the click arrives. */
    let wasOpen = false;

    const faces = $derived(facesOf(name));

    const isOpen = (): boolean => Boolean(panel?.matches(":popover-open"));

    const onPress = (): void => void (wasOpen = isOpen());

    function onClick({ target }: MouseEvent): void {
        const next = target instanceof Element ? target.closest<HTMLElement>("[data-spot]") : null;

        if (!next || !panel) {
            return;
        }

        const isSecond = next === trigger && (wasOpen || isOpen());

        wasOpen = false;

        if (isSecond) {
            panel.hidePopover();

            return;
        }

        trigger?.style.removeProperty(ANCHOR);
        next.style.setProperty(ANCHOR, "--spot");
        trigger = next;
        name = next.dataset.spot ?? "";
        // Knowing its button, the browser leads the Tab key from there into the cube.
        (panel as Opener).showPopover({ source: next });
    }

    // One listener for the page, since a lesson can name a hundred places.
    $effect(() => {
        const listeners = new AbortController();
        const { signal } = listeners;

        addEventListener("pointerdown", onPress, { signal, capture: true });
        addEventListener("click", onClick, { signal });

        return () => listeners.abort();
    });

    $effect(() => {
        void route.path;
        panel?.hidePopover();
    });
</script>

<div class="spot" popover="auto" bind:this={panel}>
    {#if name}
        {#key name}
            <CubeView
                initial={cubeWith(name)}
                view={viewOf(name)}
                label={name}
                mode="see-through"
                showMoves={false}
                isLettered
            />
        {/key}
        <ul>
            {#each faces as face}
                <li><i style:background={stickers.colors[face]}></i>{t(`face${face}`)}</li>
            {/each}
        </ul>
    {/if}
</div>

<style lang="scss">
    @use "mixins" as *;

    .spot {
        @include beside-button;
        position-anchor: --spot;
        // Light enough in both themes for the lines of a see-through cube.
        --stage: color-mix(in srgb, var(--muted) 28%, var(--surface));
        width: 200px;
        padding: 12px;

        // The cube has no moves, and at this size its buttons would lie over the place.
        :global(:is(.controls, .views)) {
            display: none;
        }
    }

    ul {
        display: grid;
        gap: 4px;
        margin: 8px 0 0;
        padding: 0;
        font-size: var(--size-small);
        list-style: none;
    }

    li {
        display: flex;
        gap: 8px;
        align-items: center;
    }

    i {
        width: 12px;
        height: 12px;
        border: 1px solid var(--line-strong);
        border-radius: 3px;

        // The colour is what it says, also in a contrast theme.
        forced-color-adjust: none;
    }
</style>
