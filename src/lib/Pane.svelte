<script lang="ts">
    import type { Snippet } from "svelte";
    import { t } from "./i18n.svelte.ts";
    import type { LessonPane } from "./lesson-pane.svelte.ts";
    import { Swipe } from "./swipe.svelte.ts";

    interface Props {
        pane: LessonPane;
        /** Whether the list lies over the page on every screen, for a page without a place for it. */
        isOver?: boolean;
        class?: string;
        children: Snippet;
    }

    let { pane, isOver = false, class: extra, children }: Props = $props();

    const swipe = new Swipe("x", -1, () => pane.close());

    function onPointerDown(event: PointerEvent): void {
        if (pane.isOpen && event.pointerType !== "mouse") {
            swipe.start(event);
        }
    }
</script>

<div
    class={["tree", { over: isOver, open: pane.isOpen, dragging: swipe.isDragging }, extra]}
    style:transform={swipe.transform}
    role="presentation"
    onpointerdown={onPointerDown}
    onpointermove={(event) => swipe.move(event)}
    onpointerup={(event) => swipe.end(event)}
    onpointercancel={(event) => swipe.end(event)}
>
    {@render children()}
</div>

<button
    class={["scrim", { over: isOver, open: pane.isOpen }]}
    type="button"
    aria-label={t("dismiss")}
    onclick={() => pane.close()}
></button>

<style lang="scss">
    @use "mixins" as *;

    @mixin over {
        z-index: 25;
        justify-self: start;

        @include drawer;
    }

    // As wide as ever while its place closes, so the names in it stay on their lines.
    .tree {
        position: sticky;
        top: var(--topbar);
        display: flex;
        flex-direction: column;
        justify-self: end;
        width: $list;
        height: calc(100dvh - var(--topbar));
        overflow: hidden;
        border-right: 1px solid var(--line);

        &:not(.over) {
            @include beside-list {
                transition: visibility 0s;

                :global([data-list="away"]) & {
                    visibility: hidden;
                    transition-delay: var(--slow);
                }
            }

            @include below($tree) {
                @include over;
            }
        }

        &.over {
            @include over;
        }
    }

    .scrim {
        display: none;

        &.over {
            z-index: 24;

            @include scrim;
        }

        @include below($tree) {
            z-index: 24;

            @include scrim;
        }
    }
</style>
