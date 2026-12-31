<script lang="ts">
    import { page } from "$app/state";
    import LoadFailed from "#lib/LoadFailed.svelte";
    import PageFrame from "#lib/PageFrame.svelte";
    import { t } from "#lib/i18n.svelte.ts";
    import { tabTitle } from "#lib/identity.ts";
    import { href } from "#lib/router.svelte.ts";
</script>

<svelte:head><title>{tabTitle(page.status === 404 ? t("notFoundTitle") : "")}</title></svelte:head>

<PageFrame>
    {#if page.status === 404}
        <h1>{t("notFoundTitle")}</h1>
        <p>{t("notFoundText")}</p>
        <p><a href={href("")}>{t("notFoundHome")}</a></p>
    {:else}
        <LoadFailed />
    {/if}
</PageFrame>

<style lang="scss">
    @use "mixins" as *;

    h1 {
        margin-bottom: 20px;
    }

    a {
        @include text-link;
    }
</style>
