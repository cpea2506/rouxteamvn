<script lang="ts">
    import { page } from "$app/state";
    import LoadFailed from "#lib/LoadFailed.svelte";
    import { say } from "#studio/messages.ts";
</script>

<main>
    {#if page.status === 503}
        <p role="alert">{page.error?.message}</p>
        <button type="button" class="button" onclick={() => location.reload()}>{say("tryAgain")}</button>
    {:else}
        <LoadFailed />
    {/if}
</main>

<style lang="scss">
    main {
        display: grid;
        gap: 12px;
        place-content: center;
        justify-items: start;
        min-height: 100dvh;
        padding: 24px;
    }
</style>
