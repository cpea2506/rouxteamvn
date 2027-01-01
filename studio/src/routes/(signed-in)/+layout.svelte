<script lang="ts">
    import { refreshAll } from "$app/navigation";
    import SignIn from "#studio/SignIn.svelte";
    import { attempt } from "#studio/failures.ts";
    import { store } from "#studio/client.ts";
    import { StudioError } from "#studio/shared/lessons.ts";
    import type { LayoutProps } from "./$types";

    let { data, children }: LayoutProps = $props();

    const signIn = (email: string, password: string, isKept: boolean): Promise<string> =>
        attempt(async () => {
            await store.signIn(email, password, isKept);
            await refreshAll();

            // A browser that keeps no cookies is as unknown as before, and the form would close over
            // an empty page.
            if (!data.begun) {
                throw new StudioError("expired");
            }
        });
</script>

{#if data.begun}
    <data.Studio begun={data.begun}>{@render children()}</data.Studio>
{:else}
    <SignIn isGate onsignin={signIn} />
{/if}
