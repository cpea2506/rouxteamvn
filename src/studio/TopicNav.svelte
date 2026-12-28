<script lang="ts">
    import Icon, { type IconName } from "../lib/Icon.svelte";
    import { href } from "../lib/router.svelte.ts";

    interface Props {
        label: string;
        /** The address that the topics are under. */
        base: string;
        /** The topics in groups, where the first one needs no name. */
        chapters: readonly { name: string; topics: readonly { id: string; name: string; icon: IconName }[] }[];
        current: string;
    }

    let { label, base, chapters, current }: Props = $props();

    /** Brings the chosen one into sight, where all of them stand in one row. */
    function show(row: HTMLElement): void {
        const chosen = row.querySelector<HTMLElement>(`[href$="/${current}/"]`);

        if (!chosen) {
            return;
        }

        const { offsetLeft: left, offsetTop: top, offsetWidth: width, offsetHeight: height } = chosen;
        const isBeside = left < row.scrollLeft || left + width > row.scrollLeft + row.clientWidth;
        const isBelow = top < row.scrollTop || top + height > row.scrollTop + row.clientHeight;

        if (isBeside || isBelow) {
            row.scrollTo(left - (row.clientWidth - width) / 2, top - (row.clientHeight - height) / 2);
        }
    }
</script>

<nav aria-label={label} {@attach show}>
    {#each chapters as { name: chapter, topics } (chapter)}
        {#if chapter}<h2>{chapter}</h2>{/if}
        {#each topics as { id, name, icon } (id)}
            <a
                class={["topic", { active: id === current }]}
                href={href(`${base}/${id}`)}
                aria-current={id === current ? "page" : undefined}
            >
                <Icon name={icon} size={18} />{name}
            </a>
        {/each}
    {/each}
</nav>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    // Fixed beside the page like the panel of a lesson. The room at the right is for a scrollbar that lies on top.
    nav {
        position: sticky;
        top: var(--topbar);
        display: grid;
        gap: 2px;
        align-content: start;
        width: 248px;
        height: calc(100dvh - var(--topbar));
        padding: 20px 18px 24px 16px;
        overflow-y: auto;
        overscroll-behavior: contain;
        border-left: 1px solid var(--line);

        // One row to swipe where there is no room beside the page.
        @include below($panel) {
            position: relative;
            top: 0;
            display: flex;
            gap: 4px;
            width: auto;
            height: auto;
            padding: 12px 24px 12px 32px;
            border-left: 0;
            --past: 24px;

            @include sideways;
        }

        @include narrow {
            padding-inline: 16px;
        }
    }

    h2 {
        flex: none;
        margin: 16px 0 4px 12px;
        color: var(--muted);
        font-size: var(--size-small);
        font-weight: 600;

        @include below($panel) {
            align-self: center;
            margin: 0 4px 0 16px;
        }
    }

    .topic {
        @include menu-item;
        flex: none;
        text-decoration: none;

        &.active {
            @include current;
        }

        @include below($panel) {
            width: auto;
            white-space: nowrap;
        }
    }
</style>
