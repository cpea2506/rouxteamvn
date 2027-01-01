<script lang="ts">
    import { i18n } from "../lib/i18n.svelte.ts";
    import { OTHER, type Share } from "./shared/lessons.ts";
    import { say } from "./messages.ts";

    interface Props {
        title: string;
        shares: Share[];
        nameOf?: (name: string) => string;
        /** Set where the parts make no whole, so each shows its number. */
        isCounted?: boolean;
    }

    let { title, shares, nameOf = (name) => name, isCounted = false }: Props = $props();

    const id = $props.id();

    const whole = $derived(shares.reduce((total, { count }) => total + count, 0));
    const format = $derived(new Intl.NumberFormat(i18n.locale, isCounted ? {} : { style: "percent" }));
</script>

<section aria-labelledby={id}>
    <h2 {id}>{title}</h2>
    {#if shares.length}
        <ul>
            {#each shares as { name, count } (name)}
                <li>
                    <span class="name">{name === OTHER && !isCounted ? say("statsOther") : nameOf(name)}</span>
                    <span class="count">{format.format(isCounted ? count : count / whole)}</span>
                    {#if !isCounted}
                        <span class="track" aria-hidden="true">
                            <span style:width="{(count / whole) * 100}%"></span>
                        </span>
                    {/if}
                </li>
            {/each}
        </ul>
    {:else}
        <p class="note">{say(isCounted ? "statsNoneMissing" : "statsNone")}</p>
    {/if}
</section>

<style lang="scss">
    h2 {
        margin: 0 0 8px;
        font-size: var(--size-control);
        font-weight: 600;
    }

    ul {
        display: grid;
        gap: 8px;
        margin: 0;
        padding: 0;
        list-style: none;
    }

    li {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        gap: 4px 12px;
        font-size: var(--size-small);
        line-height: var(--leading-control);
    }

    .name {
        overflow-wrap: anywhere;
    }

    .count {
        color: var(--muted);
        font-variant-numeric: tabular-nums;
    }

    .track {
        grid-column: 1 / -1;
        height: 4px;
        border-radius: 2px;
        background: var(--line);

        > span {
            display: block;
            height: 100%;
            min-width: 2px;
            border-radius: inherit;
            background: var(--muted);
        }
    }
</style>
