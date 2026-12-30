<script lang="ts">
    import { tick } from "svelte";
    import Outline from "./Outline.svelte";
    import type { OutlineItem } from "./content/parts.ts";
    import { isCalm } from "./calm.ts";
    import { t } from "./i18n.svelte.ts";
    import { href, route } from "./router.svelte.ts";

    interface Props {
        items: OutlineItem[];
        /** Id of the part being read, which stays in sight. */
        active: string;
    }

    let { items, active }: Props = $props();

    let frame = $state<HTMLElement>();

    // Scrolls only the outline, where the browser would move the page behind it as well.
    $effect(() => {
        void active;

        void tick().then(() => {
            const row = frame?.querySelector<HTMLElement>("[aria-current]");

            frame?.scrollTo({
                top: row ? row.offsetTop - frame.clientHeight / 2 : 0,
                behavior: isCalm() ? "instant" : "smooth",
            });
        });
    });
</script>

<nav aria-label={t("onThisPage")} bind:this={frame}>
    <p class="title">{t("onThisPage")}</p>
    <Outline {items} {active} hrefOf={(id) => href(route.path, id)} />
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
