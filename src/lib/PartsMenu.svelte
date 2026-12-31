<script lang="ts">
    import Icon from "./Icon.svelte";
    import Outline from "./Outline.svelte";
    import type { OutlineItem } from "./content/parts.ts";
    import { t } from "./i18n.svelte.ts";
    import { href, route } from "./router.svelte.ts";

    interface Props {
        items: OutlineItem[];
        /** Id of the part being read. */
        active: string;
    }

    let { items, active }: Props = $props();

    let menu = $state<HTMLDivElement>();

    const at = $derived(items.findIndex(({ id }) => id === active));
</script>

{#snippet step(id: string | undefined, label: string, side: string)}
    {#if id}
        <a class={["icon-button", side]} href={href(route.path, id)} aria-label={label} data-tip={label}>
            <Icon name="chevron" size={18} />
        </a>
    {:else}
        <button type="button" class={["icon-button", side]} disabled aria-label={label}>
            <Icon name="chevron" size={18} />
        </button>
    {/if}
{/snippet}

<nav class="parts" aria-label={t("onThisPage")} data-bar>
    <button type="button" class="open" popovertarget="parts">
        <span class="name">{items[at]?.title ?? t("onThisPage")}</span>
        {#if at >= 0}<span class="count">{at + 1}/{items.length}</span>{/if}
        <Icon name="chevron" size={16} />
    </button>
    {@render step(items[at - 1]?.id, t("previousPart"), "previous")}
    {@render step(items[at + 1]?.id, t("nextPart"), "next")}
    <div id="parts" class="menu" popover="auto" bind:this={menu}>
        <Outline {items} {active} hrefOf={(id) => href(route.path, id)} onopen={() => menu?.hidePopover()} />
    </div>
</nav>

<style lang="scss">
    @use "mixins" as *;

    // A second bar under the first one, for wherever the outline beside the page has no room.
    .parts {
        --gutter: 16px;

        position: sticky;
        top: var(--topbar);
        z-index: 5;
        display: none;
        align-items: center;
        margin: -40px calc(-1 * var(--gutter)) 20px;
        padding: 2px var(--gutter);
        border-bottom: 1px solid var(--line);

        @include glass(var(--bg), 82%);

        @include beside-list {
            --gutter: 32px;
        }

        @include below($parts) {
            display: flex;
        }
    }

    .open {
        display: inline-flex;
        gap: 8px;
        align-items: center;
        min-width: 0;
        min-height: $finger;
        margin-right: auto;
        padding: 0;
        border: 0;
        background: none;
        color: var(--ink);
        font-size: var(--size-control);
        font-weight: 600;
        cursor: pointer;
        anchor-name: --parts;

        @include pressable;

        :global(svg) {
            flex: none;
        }
    }

    .name {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .count {
        flex: none;
        color: var(--muted);
        font: 500 var(--size-tiny) var(--font-mono);
    }

    .icon-button {
        &.previous :global(svg) {
            transform: rotate(90deg);
        }

        &.next {
            margin-right: -10px;

            :global(svg) {
                transform: rotate(-90deg);
            }
        }
    }

    .menu {
        position-anchor: --parts;

        @include beside-button;

        max-height: min(70dvh, 560px);
        padding: 12px;
    }
</style>
