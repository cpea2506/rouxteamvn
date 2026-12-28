<script lang="ts">
    import type { Credits } from "./content/types.ts";
    import { dayIn } from "./content/values.ts";
    import { i18n, t } from "./i18n.svelte.ts";
    import { initialsOf } from "./text.ts";

    let { creator, maintainer, updated }: Credits = $props();

    /** One person who did both is named once. */
    const people = $derived(
        [
            { role: "createdBy", name: creator },
            { role: "maintainedBy", name: maintainer === creator ? "" : maintainer },
        ].filter(({ name }) => name) as { role: "createdBy" | "maintainedBy"; name: string }[],
    );
</script>

<dl>
    {#each people as { role, name }}
        <div>
            <span class="initials" aria-hidden="true">{initialsOf(name)}</span>
            <dt>{t(role)}</dt>
            <dd>{name}</dd>
        </div>
    {/each}
    {#if updated}
        <div>
            <dt>{t("lastUpdated")}</dt>
            <dd><time datetime={updated}>{dayIn(i18n.locale, updated)}</time></dd>
        </div>
    {/if}
</dl>

<style lang="scss">
    dl {
        display: flex;
        flex-wrap: wrap;
        gap: 16px 40px;
        max-width: var(--measure);
        margin: 56px 0 0;
        padding-top: 24px;
        border-top: 1px solid var(--line);
        font-size: var(--size-small);
        line-height: var(--leading-control);
    }

    div {
        display: grid;
        grid-template-columns: auto minmax(0, 1fr);
        column-gap: 10px;
        align-content: center;
        align-items: center;
    }

    dt {
        grid-column: 2;
        color: var(--muted);
    }

    dd {
        grid-column: 2;
        margin: 0;
        font-weight: 600;
        overflow-wrap: anywhere;
    }

    .initials {
        display: grid;
        grid-row: span 2;
        place-items: center;
        width: 36px;
        height: 36px;
        border-radius: 50%;
        background: var(--wash);
        font-weight: 600;
    }

    // Starts where the others do, though it has no circle.
    div:not(:has(.initials)) {
        grid-template-columns: minmax(0, 1fr);

        > * {
            grid-column: 1;
        }
    }
</style>
