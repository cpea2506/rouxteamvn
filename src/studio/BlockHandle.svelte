<script lang="ts">
    import type { Command } from "prosemirror-state";
    import type { Snippet } from "svelte";
    import Icon, { type IconName } from "../lib/Icon.svelte";
    import InsertMenu from "./InsertMenu.svelte";
    import Menu from "../lib/Menu.svelte";
    import { duplicate, joinGrid, move, remove, splitGrid } from "./blocks.ts";
    import { gliding, isCarrying, pickUp, posOf } from "./carry.ts";
    import type { LessonEditor } from "./editor.svelte.ts";
    import { say, type StudioKey } from "./messages.ts";
    import { nodes } from "./schema.ts";

    interface Props {
        editor: LessonEditor;
        /** The page around the text, which the handle is placed in. */
        page: HTMLElement;
        oncube: (at?: number) => void;
        onpicture: (at?: number) => void;
        embedMenu: Snippet<[close: () => void, at?: number]>;
    }

    let { editor, page, oncube, onpicture, embedMenu }: Props = $props();

    let hovered = $state.raw<HTMLElement>();
    let root = $state<HTMLElement>();
    let box = $state({ top: 0, left: 0 });

    /** The block under the pointer, or the one with the cursor on a screen without a pointer. */
    const target = $derived.by(() => {
        const { doc } = editor.state;
        const { view, current } = editor;
        const found = view && hovered?.isConnected ? posOf(view, hovered) : undefined;
        const pos = found ?? (editor.hasCursor ? current?.pos : undefined);
        const node = pos === undefined || pos > doc.content.size ? null : doc.nodeAt(pos);

        return node && pos !== undefined ? { node, pos } : undefined;
    });

    const isCube = $derived(target?.node.type === nodes.cube);

    const isInColumn = $derived(
        Boolean(target && !isCube && editor.state.doc.resolve(target.pos).parent.type === nodes.column),
    );

    const at = $derived(target?.pos);

    $effect(() => {
        const dom = target && editor.view?.nodeDOM(target.pos);

        if (!target || !(dom instanceof HTMLElement)) {
            return;
        }

        const { isTextblock } = target.node;

        const place = () => {
            const from = page.getBoundingClientRect();
            const to = dom.getBoundingClientRect();
            const { lineHeight, paddingTop } = getComputedStyle(dom);
            const line = Number.parseFloat(lineHeight);
            const isText = isTextblock && !Number.isNaN(line);
            const half = (root?.firstElementChild?.clientHeight ?? 0) / 2;
            // A line of text is centred on the handle, while a cube has it on its edge, above the title.
            const middle = isText ? Number.parseFloat(paddingTop) + line / 2 - half : isCube ? -12 : 0;

            box = {
                top: to.top - from.top + middle,
                left: isCube ? to.left - from.left - 8 : isInColumn ? to.left - from.left - 30 : 0,
            };
        };

        place();
        const observer = new ResizeObserver(place);

        observer.observe(page);

        return () => observer.disconnect();
    });

    $effect(() => {
        // The handle stays with its block while one of its menus is open, and while a pointer drags the block.
        const isInUse = ({ buttons }: PointerEvent) => buttons || root?.querySelector(":popover-open");

        const onmove = (event: PointerEvent) => {
            const over = event.target as HTMLElement;

            if (event.pointerType === "touch" || isInUse(event) || root?.contains(over)) {
                return;
            }

            const cell = over.closest?.<HTMLElement>(".cell");

            if (cell) {
                return void (hovered = cell);
            }

            const frame = over.closest?.(".column") ?? editor.view?.dom;
            const blocks = [...(frame?.children ?? [])] as HTMLElement[];

            const block = blocks.find((each) => {
                const { top, bottom } = each.getBoundingClientRect();

                return event.clientY >= top && event.clientY <= bottom;
            });

            if (block && !block.classList.contains("gallery")) {
                hovered = block;
            }
        };

        page.addEventListener("pointermove", onmove);

        const onleave = (event: PointerEvent) => {
            if (!isInUse(event)) {
                hovered = undefined;
            }
        };

        page.addEventListener("pointerleave", onleave);

        return () => {
            page.removeEventListener("pointermove", onmove);
            page.removeEventListener("pointerleave", onleave);
        };
    });
</script>

{#snippet item(icon: IconName, key: StudioKey, command: Command, close: () => void)}
    <button
        type="button"
        class="item"
        disabled={!editor.can(command)}
        onclick={() => {
            // Runs first, since the command is for the block that the next lines forget.
            editor.run(command);
            close();
            hovered = undefined;
        }}
    >
        <Icon name={icon} size={18} />{say(key)}
    </button>
{/snippet}

{#if target}
    <div
        class={["handle", { cube: isCube, inner: isInColumn, gone: isCarrying(editor.state) }]}
        bind:this={root}
        style:top={`${box.top}px`}
        style:left={`${box.left}px`}
    >
        <Menu label={say("addBelow")} icon="plus">
            {#snippet children(close)}
                <InsertMenu
                    {editor}
                    {at}
                    {oncube}
                    {onpicture}
                    {embedMenu}
                    close={() => {
                        close();
                        hovered = undefined;
                    }}
                />
            {/snippet}
        </Menu>
        <Menu
            label={say("blockMenu")}
            icon="grip"
            ongrab={(event) => {
                if (editor.view && at !== undefined) {
                    pickUp(editor.view, event, at);
                }
            }}
        >
            {#snippet children(close)}
                {@render item("up", isCube ? "moveEarlier" : "moveUp", gliding(move(-1, at)), close)}
                {@render item("down", isCube ? "moveLater" : "moveDown", gliding(move(1, at)), close)}
                {@render item("copy", "duplicate", duplicate(at ?? 0), close)}
                {#if isCube && editor.can(splitGrid(at ?? 0))}
                    {@render item("row", "splitRow", splitGrid(at ?? 0), close)}
                {:else if isCube && editor.can(joinGrid(at ?? 0))}
                    {@render item("row", "joinRow", joinGrid(at ?? 0), close)}
                {/if}
                {@render item("trash", "remove", remove(at ?? 0), close)}
            {/snippet}
        </Menu>
    </div>
{/if}

<style lang="scss">
    @use "mixins" as *;

    .handle {
        position: absolute;
        z-index: 5;
        display: flex;
        color: var(--muted);

        :global(> .icon-button) {
            width: 26px;
            height: 32px;
            border-radius: var(--radius-small);
            color: inherit;

            // Narrow, because both have to fit beside the text of a phone.
            @include touch {
                width: 28px;
                min-width: 0;
                height: $finger;
            }
        }

        // Hidden and not left out, because a finger that is still down belongs to it.
        &.gone {
            visibility: hidden;
        }

        :global(> .icon-button.grip) {
            cursor: grab;
            touch-action: none;

            &:active {
                cursor: grabbing;
            }
        }

        // Has only the gap beside a column, which is as wide as one button.
        &.inner {
            flex-direction: column;
        }

        &:not(.cube) {
            @include narrow {
                flex-direction: column;
            }
        }

        // Over a cube the page shows through, so the buttons need a ground of their own.
        &.cube {
            border: 1px solid var(--line);
            border-radius: var(--radius-small);
            background: var(--surface);

            :global(> .icon-button) {
                @include touch {
                    min-width: $finger;
                }
            }
        }
    }
</style>
