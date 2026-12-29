<script lang="ts">
    import type { Credits } from "./content/types.ts";
    import { dayIn } from "./content/values.ts";
    import { i18n, t } from "./i18n.svelte.ts";
    import { initialsOf } from "./text.ts";

    interface Props extends Credits {
        /** Set where the names end the page instead of standing under its title. */
        isLast?: boolean;
    }

    let { creator, maintainer, updated, isLast = false }: Props = $props();

    /** One person who did both is named once. */
    const people = $derived(
        [
            { role: "createdBy", name: creator },
            { role: "maintainedBy", name: maintainer === creator ? "" : maintainer },
        ].filter(({ name }) => name) as { role: "createdBy" | "maintainedBy"; name: string }[],
    );
</script>

<dl class={{ last: isLast }}>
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
        gap: 8px 24px;
        max-width: var(--measure);
        margin: 0 0 40px;
        font-size: var(--size-small);
        line-height: var(--leading-control);
    }

    .last {
        margin: 56px 0 0;
        padding-top: 24px;
        border-top: 1px solid var(--line);
    }

    div {
        display: flex;
        gap: 6px;
        align-items: center;
        min-height: 28px;
    }

    dt {
        color: var(--muted);
    }

    dd {
        margin: 0;
        font-weight: 600;
        overflow-wrap: anywhere;
    }

    .initials {
        display: grid;
        flex: none;
        place-items: center;
        width: 1.75rem;
        height: 1.75rem;
        margin-right: 2px;
        border-radius: 50%;
        background: var(--wash);
        font-size: var(--size-tiny);
        font-weight: 600;
    }
</style>
