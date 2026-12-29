<script lang="ts">
    import { onMount } from "svelte";
    import Icon from "../Icon.svelte";
    import { t } from "../i18n.svelte.ts";
    import type { Place } from "../last-place.ts";
    import { href } from "../router.svelte.ts";
    import { widgetSite } from "./site.ts";

    const { titleOf, firstLesson, lastPlace } = widgetSite();

    let last = $state.raw<Place>();
    const path = $derived(last?.path ?? firstLesson());

    // The file of the page is the same for everybody, so it has the first lesson until the browser is asked.
    onMount(() => (last = lastPlace()));
</script>

{#if path}
    <a href={href(path, last?.part)}>
        <span>
            <small>{t(last ? "continueLesson" : "startLesson")}</small>
            <strong>{titleOf(path)}</strong>
        </span>
        <Icon name="arrow-right" size={18} />
    </a>
{/if}

<style lang="scss">
    @use "mixins" as *;

    a {
        @include lesson-card;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        max-width: 28rem;
    }

    span {
        display: grid;
        gap: 4px;
        min-width: 0;
    }

    small {
        color: var(--muted);
        font-size: var(--size-small);
    }
</style>
