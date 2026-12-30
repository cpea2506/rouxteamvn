<script lang="ts">
    import type { OutlineItem } from "./content/parts.ts";

    interface Props {
        items: OutlineItem[];
        /** Id of the part being read. */
        active: string;
        hrefOf: (id: string) => string;
        onopen?: () => void;
    }

    let { items, active, hrefOf, onopen }: Props = $props();
</script>

<ul>
    {#each items as { id, title, level } (id)}
        <li>
            <a
                href={hrefOf(id)}
                class={["part", { active: id === active }]}
                style:--depth={level - 1}
                aria-current={id === active ? "location" : undefined}
                onclick={onopen}
            >
                {title}
            </a>
        </li>
    {/each}
</ul>

<style lang="scss">
    @use "mixins" as *;

    ul {
        margin: 0;
        padding: 0;
        border-left: 1px solid var(--line);
        list-style: none;
    }

    .part {
        display: block;
        width: 100%;
        margin-left: -1px;
        padding: 3px 12px 3px calc(12px * var(--depth));
        border: 0;
        border-left: 2px solid transparent;
        background: none;
        color: var(--muted);
        font: inherit;
        font-size: var(--size-small);
        line-height: var(--leading-control);
        text-align: left;
        text-decoration: none;
        overflow-wrap: anywhere;
        cursor: pointer;

        @include touch {
            padding-block: 12px;
        }

        &.active {
            border-left-color: var(--ink);
            color: var(--ink);
            font-weight: 600;
        }

        @include hover-capable {
            &:hover {
                color: var(--ink);
            }
        }
    }
</style>
