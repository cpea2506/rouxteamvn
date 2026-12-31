<script lang="ts">
    import type { Snippet } from "svelte";
    import "../../../src/styles/app.scss";
    // Applies what somebody chose, such as larger text, before they are signed in.
    import "#studio/preferences.svelte.ts";
    import { i18n } from "#lib/i18n.svelte.ts";

    let { children }: { children: Snippet } = $props();

    $effect(() => {
        document.documentElement.lang = i18n.locale;
    });
</script>

{@render children()}
