<script lang="ts">
    import Footer from "../lib/Footer.svelte";
    import type { SiteContent } from "../lib/content/settings.ts";
    import { said } from "../lib/i18n.svelte.ts";
    import ChangeList from "./ChangeList.svelte";
    import PreviewDialog from "./PreviewDialog.svelte";
    import { copiesOf } from "./copies.ts";
    import type { PageLink, Setting } from "./shared/lessons.ts";
    import { SETTINGS, changesIn } from "./shared/forms.ts";

    interface Props {
        canPublish: boolean;
        /** Opens a saved copy of a setting, or nothing after telling what went wrong. */
        onopen: (path: string, version?: string) => Promise<Setting | undefined>;
        onpublish: (path: string, version: string) => void;
    }

    let { canPublish, onopen, onpublish }: Props = $props();

    let dialog = $state<PreviewDialog>();
    let link = $state.raw<PageLink>();
    let shown = $state.raw<Setting>();
    let live = $state.raw<Setting>();
    let isMarking = $state(false);

    const site = $derived(shown?.content as SiteContent | undefined);
    const changes = $derived(shown && live ? changesIn(SETTINGS[shown.path], live.content, shown.content) : []);

    export async function show(next: PageLink, from: Element | null): Promise<void> {
        const copies = await copiesOf(next, onopen);

        if (!copies) {
            return;
        }

        link = next;
        shown = copies.draft;
        live = copies.live;
        isMarking = Boolean(live);
        dialog?.show(from);
    }
</script>

<PreviewDialog
    bind:this={dialog}
    author={link?.author}
    {canPublish}
    onpublish={() => link && onpublish(link.path, link.draft)}
    onclosed={() => (shown = undefined)}
    {isMarking}
    onmark={changes.length ? () => (isMarking = !isMarking) : undefined}
>
    {#if site}
        {#if isMarking && changes.length}<div class="summary"><ChangeList {changes} /></div>{/if}
        <p class="links">{site.menu.map(({ label }) => said(label)).join(" · ")}</p>
        <Footer links={site.links} />
    {/if}
</PreviewDialog>

<style lang="scss">
    .summary {
        max-width: 48rem;
        margin-bottom: 32px;
        padding-bottom: 20px;
        border-bottom: 1px solid var(--line);
    }

    .links {
        color: var(--muted);
    }
</style>
