<script lang="ts">
    import type { LabelledLink } from "./content/settings.ts";
    import { said } from "./i18n.svelte.ts";
    import { SITE } from "./identity.ts";
    import { linkTo } from "./router.svelte.ts";

    interface Props {
        links: LabelledLink[];
    }

    let { links }: Props = $props();
</script>

<footer>
    {#each SITE.footer as line}<p>{said(line)}</p>{/each}
    {#if links.length}
        <nav>
            {#each links as { label, href }}<a {...linkTo(href)}>{said(label)}</a>{/each}
        </nav>
    {/if}
</footer>

<style lang="scss">
    @use "mixins" as *;

    footer {
        padding: 32px 24px;
        border-top: 1px solid var(--line);
        color: var(--muted);
        font-size: var(--size-small);
        text-align: center;
    }

    p {
        max-width: 52rem;
        margin: 0 auto;
        line-height: var(--leading-short);
    }

    nav {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 0 20px;
        margin-top: 4px;
    }

    a {
        @include text-link;

        @include touch {
            display: inline-flex;
            align-items: center;
            min-height: $finger;
        }
    }
</style>
