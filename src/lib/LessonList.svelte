<script lang="ts" module>
    /** An entry after the lessons, such as the page to practise on. */
    interface MoreLink {
        path: string;
        title: string;
        link: Pick<HTMLAnchorAttributes, "href" | "target" | "rel" | "aria-haspopup">;
        isHere: boolean;
    }
</script>

<script lang="ts">
    import { untrack, type Snippet } from "svelte";
    import type { Attachment } from "svelte/attachments";
    import type { HTMLAnchorAttributes } from "svelte/elements";
    import Icon from "./Icon.svelte";
    import { t } from "./i18n.svelte.ts";
    import { readSaved, save } from "./storage.ts";
    import type { NavNode } from "./content/types.ts";

    interface Props {
        nodes: NavNode[];
        /** The page that is open. */
        path: string;
        hrefOf: (path: string) => string;
        accentOf: (path: string) => string;
        /** What stands at the end of a name, told whether the lessons under it are out of sight. */
        marks?: Snippet<[path: string, isFolded: boolean]>;
        /** What stands at the end of a row. */
        count?: Snippet<[NavNode]>;
        /** Buttons on the row of the open page. */
        tools?: Snippet;
        /** Lets the rows be put into another order. */
        sorting?: Attachment<HTMLElement>;
        onopen?: () => void;
        /** Shows only the lessons around the open one, until somebody folds the list in their own way. */
        startsFolded?: boolean;
        /** Stays in sight below the lessons, however long their list is. */
        more?: readonly MoreLink[];
    }

    let {
        nodes,
        path,
        hrefOf,
        accentOf,
        marks,
        count,
        tools,
        sorting,
        onopen,
        startsFolded = false,
        more = [],
    }: Props = $props();

    const FOLDED = "folded";

    let scroller = $state<HTMLElement>();
    /** The lessons whose own lessons are out of sight, by their addresses. */
    let folded = $state.raw<readonly string[]>((readSaved(FOLDED) ?? "").split(" ").filter(Boolean));

    const parentsIn = (list: NavNode[]): string[] =>
        list.flatMap(({ path: each, children }) => (children.length ? [each, ...parentsIn(children)] : []));

    let isNew = untrack(() => startsFolded) && readSaved(FOLDED) === null;

    // The lessons can arrive after the list.
    $effect.pre(() => {
        if (isNew && nodes.length) {
            isNew = false;
            folded = parentsIn(nodes).filter((each) => each !== path && !path.startsWith(`${each}/`));
        }
    });

    function fold(paths: readonly string[]): void {
        folded = paths;
        save(FOLDED, paths.join(" "));
    }

    /** Scrolls only the list, where the browser would move the page behind it as well. */
    function bringIntoSight(list: HTMLElement, row: Element): void {
        const [frame, place] = [list, row].map((each) => each.getBoundingClientRect()) as [DOMRect, DOMRect];
        const margin = place.height;

        if (place.top < frame.top + margin) {
            list.scrollTop += place.top - frame.top - margin;
        } else if (place.bottom > frame.bottom - margin) {
            list.scrollTop += place.bottom - frame.bottom + margin;
        }
    }

    // A lesson that opens can be seen in the list, also one that a link led to.
    $effect(() => {
        const open = path;

        untrack(() => {
            // The first look of the list is nobody's choice, so it is worked out anew each time.
            const isChosen = readSaved(FOLDED) !== null;
            const left = folded.filter((each) => !open.startsWith(`${each}/`) && (isChosen || each !== open));

            if (left.length < folded.length) {
                folded = left;

                if (isChosen) {
                    save(FOLDED, left.join(" "));
                }
            }
        });

        const row = scroller?.querySelector("[aria-current]");

        if (scroller && row) {
            bringIntoSight(scroller, row);
        }
    });
</script>

{#snippet branch(node: NavNode)}
    {const isFolded = $derived(folded.includes(node.path))}
    <li style:--accent={accentOf(node.path)}>
        <div class={["row", { parent: node.children.length }]}>
            <a
                class={{ current: node.path === path, top: !node.path.includes("/") }}
                href={hrefOf(node.path)}
                aria-current={node.path === path ? "page" : undefined}
                onclick={onopen}
            >
                <span class="name">{node.title}</span>
                {#if marks}<span class="marks">{@render marks(node.path, isFolded)}</span>{/if}
                {@render count?.(node)}
            </a>
            {#if tools && node.path === path}
                <div class="order">{@render tools()}</div>
            {/if}
            {#if node.children.length}
                <button
                    type="button"
                    class="icon-button fold"
                    aria-expanded={!isFolded}
                    aria-label={t("lessonsIn", { name: node.title })}
                    data-tip={t(isFolded ? "unfold" : "fold")}
                    onclick={() =>
                        fold(isFolded ? folded.filter((other) => other !== node.path) : [...folded, node.path])}
                >
                    <Icon name="chevron" size={16} />
                </button>
            {/if}
        </div>
        {#if node.children.length}
            <div class={["inside", { folded: isFolded }]}>
                <ul class={{ movable: sorting }} data-under={node.path} {@attach sorting}>
                    {#each node.children as child (child.path)}{@render branch(child)}{/each}
                </ul>
            </div>
        {/if}
    </li>
{/snippet}

<nav aria-label={t("lessons")}>
    <div class="scroller" bind:this={scroller}>
        <ul class={{ movable: sorting }} data-under="" {@attach sorting}>
            {#each nodes as node (node.path)}{@render branch(node)}{/each}
        </ul>
    </div>
    {#if more.length}
        <ul class="more">
            {#each more as { path: each, title, link, isHere } (each)}
                <li style:--accent="var(--ink)">
                    <a
                        class={["top", { current: isHere }]}
                        {...link}
                        aria-current={isHere ? "page" : undefined}
                        onclick={onopen}
                    >
                        <span class="name">{title}</span>
                        {#if marks}<span class="marks">{@render marks(each, false)}</span>{/if}
                    </a>
                </li>
            {/each}
        </ul>
    {/if}
</nav>

<style lang="scss">
    @use "mixins" as *;

    ul {
        margin: 0;
        padding: 0;
        list-style: none;

        @include sortable(".row");

        ul {
            @include lesson-indent;
        }
    }

    nav {
        flex: 1;
        display: flex;
        flex-direction: column;
        min-height: 0;
    }

    .more {
        flex: none;
        padding: 8px 16px max(8px, env(safe-area-inset-bottom));
        border-top: 1px solid var(--line);
    }

    .scroller > ul > li {
        margin-bottom: 10px;
    }

    // Only the lessons scroll, so what stands above and below them stays in view.
    .scroller {
        flex: 1;
        min-height: 0;
        padding: 16px 16px 48px;
        overflow: auto;
        overscroll-behavior: contain;
        touch-action: pan-y;
        mask-image: linear-gradient(transparent, #000 16px);
    }

    .row {
        position: relative;
    }

    a {
        @include lesson-link;
        overflow-wrap: anywhere;

        @media (pointer: fine) {
            padding-block: calc(7px * var(--room, 1));

            &:global(.top) {
                padding-block: calc(8px * var(--room, 1));
            }
        }
    }

    .name {
        min-width: 0;
    }

    .marks {
        position: relative;
        display: flex;
        flex: none;
        gap: 4px;
        align-items: center;
        white-space: nowrap;

        &:not(:has(:global(*))) {
            display: none;
        }
    }

    // The buttons lie on the row, whose name keeps clear of them.
    .row {
        --button: 30px;
        --taken: 0px;
        --moving: 0px;

        @include touch {
            --button: #{$finger};
        }

        // The marks stand in one column, whether their row can be folded or not.
        &:is(.parent, :has(.marks > :global(:not(.turning)))) {
            --taken: var(--button);
        }

        &:has(.order) {
            --moving: calc(2 * var(--button));
        }

        a {
            padding-right: max(10px, calc(var(--taken) + var(--moving) + 4px));
        }
    }

    .order {
        position: absolute;
        inset: 0 calc(var(--taken) + 3px) 0 auto;
        display: flex;
        align-items: center;
    }

    .fold {
        position: absolute;
        top: calc(50% - var(--button) / 2);
        right: 3px;
        color: var(--muted);

        :global(svg) {
            transition: transform var(--slow) var(--ease);
        }

        &[aria-expanded="false"] :global(svg) {
            transform: rotate(-90deg);
        }
    }

    .inside {
        display: grid;
        grid-template-rows: 1fr;
        transition:
            grid-template-rows var(--slow) var(--ease),
            visibility 0s;

        // Keeps the frame around a chosen name whole at its right end.
        > ul {
            min-height: 0;
            margin-right: -4px;
            padding-right: 4px;

            // Only cut off, since bringing a lesson into sight would scroll a hidden one while it opens.
            overflow: clip;
        }

        &.folded {
            grid-template-rows: 0fr;
            visibility: hidden;
            transition-delay: 0s, var(--slow);

            > ul {
                margin-block: 0;
            }
        }
    }

    .row :global(.icon-button) {
        @include hover-capable {
            &:hover {
                background: var(--line-strong);
            }
        }
    }
</style>
