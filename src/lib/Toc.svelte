<script lang="ts">
    import Outline, { type OutlineItem } from "./Outline.svelte";
    import { t } from "./i18n.svelte.ts";
    import { href, route } from "./router.svelte.ts";
    import { watchParts } from "./reading.ts";

    interface Props {
        headings: OutlineItem[];
        /** Whether the page has all its headings yet. */
        isWhole: boolean;
    }

    let { headings, isWhole }: Props = $props();

    let activeId = $state("");

    $effect(() => {
        void isWhole;

        return watchParts(
            headings.map(({ id }) => id),
            (id) => (activeId = id),
        );
    });
</script>

<nav aria-label={t("onThisPage")}>
    <p class="title">{t("onThisPage")}</p>
    <Outline items={headings} active={activeId} hrefOf={(id) => href(route.path, id)} />
</nav>

<style lang="scss">
    nav {
        position: sticky;
        top: calc(var(--topbar) + 24px);
        max-height: calc(100dvh - var(--topbar) - 48px);
        overflow-y: auto;
    }
    .title {
        margin: 0 0 8px;
        color: var(--muted);
        font-size: var(--size-small);
        font-weight: 600;
    }
</style>
