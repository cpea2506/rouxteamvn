<script lang="ts">
    import { untrack, type Snippet } from "svelte";
    import LessonText from "../lib/LessonText.svelte";
    import { pageIn } from "../lib/content/translations.ts";
    import { withValues, type Totals } from "../lib/content/values.ts";
    import { i18n, said } from "../lib/i18n.svelte.ts";
    import { lessonColor } from "../lib/accent.ts";
    import type { WidgetSite } from "../lib/widgets/site.ts";
    import EmbedMenu from "./EmbedMenu.svelte";
    import LinkPopup from "./LinkPopup.svelte";
    import Panel from "./Panel.svelte";
    import Segments from "../lib/Segments.svelte";
    import Toolbar from "./Toolbar.svelte";
    import type { LessonEditor } from "./editor.svelte.ts";
    import { store } from "./client.ts";
    import { type LessonLink } from "./shared/lessons.ts";
    import { addEmbed } from "./media.ts";
    import { say } from "./messages.ts";
    import { showSiteColors } from "./preferences.svelte.ts";
    import { bundleOf } from "./shared/pages.ts";
    import { siteTotals, today } from "./widgets.ts";

    interface Props {
        /** An editor of its own, whose lesson is never saved. */
        editor: LessonEditor;
        lessons: LessonLink[];
        site: WidgetSite;
        /** Whether the page is shown as readers see it. */
        isRead: boolean;
        hasTools: boolean;
        hasPanel: boolean;
        /** Whether the panel also holds what belongs to the whole page. */
        hasPage?: boolean;
        /** Whether the name of the lesson stands above it, as on the site. */
        hasTitle?: boolean;
        oncube: () => void;
        onreset: () => void;
        /** Stands before the switch between writing and reading. */
        lead?: Snippet;
        /** Stands in the page while there is nothing else to show. */
        empty?: Snippet;
    }

    let {
        editor,
        lessons,
        site,
        isRead = $bindable(),
        hasTools,
        hasPanel,
        hasPage = false,
        hasTitle = false,
        oncube,
        onreset,
        lead,
        empty,
    }: Props = $props();

    let totals = $state.raw<Totals>();

    /** The page as the site builds it, only made while it is shown. */
    const page = $derived.by(() => {
        if (!isRead) {
            return undefined;
        }

        const bundle = bundleOf("", editor.lesson());

        return pageIn(i18n.locale, totals ? withValues(bundle, totals, today()) : bundle);
    });

    $effect(() => {
        const { locale } = i18n;

        untrack(() => editor.switchTo(locale));
    });

    $effect(() => (isRead ? showSiteColors() : undefined));

    siteTotals().then(
        (found) => (totals = found),
        () => undefined,
    );
</script>

{#snippet embedMenu(close: () => void)}
    <EmbedMenu {close} onadd={(address) => addEmbed(editor, address, {})} />
{/snippet}

<div class="head">
    {@render lead?.()}
    <div class="views">
        <Segments
            label={say("preview")}
            options={[
                { value: 0, label: say("view-write") },
                { value: 1, label: say("view-read") },
            ]}
            value={Number(isRead)}
            onpick={(next) => (isRead = Boolean(next))}
        />
        <button type="button" class="chip" onclick={onreset}>{say("startOver")}</button>
    </div>
</div>
<div class="room">
    <div class={["live", { wide: isRead || !hasPanel }]}>
        <div class="tools" hidden={isRead || !hasTools}>
            <Toolbar {editor} {oncube} {embedMenu} />
        </div>
        <div class="sheet">
            {#if hasTitle && !isRead && editor.path}<p class="title">
                    {said(editor.title)}
                </p>{/if}
            <!-- The editor needs its place all the time, so it is only hidden while the page is read. -->
            <div
                class="document"
                role="none"
                hidden={isRead}
                {@attach (target) =>
                    untrack(() => editor.mount(target, { site, onfiles: (files) => files.length > 0 }))}
            ></div>
            <LinkPopup {editor} {lessons} />
            {#if page}
                <LessonText
                    page={hasTitle ? page : { ...page, layout: { hides: ["title"] } }}
                    accent={lessonColor(undefined)}
                    pictureOf={(file) => ({ src: store.pictureUrl(file) })}
                />
            {:else}
                {@render empty?.()}
            {/if}
        </div>
        {#if !isRead && hasPanel && editor.path}
            <aside>
                <Panel
                    {editor}
                    {lessons}
                    isFixed={true}
                    canRemove={false}
                    {hasPage}
                    onembed={(address, place) => addEmbed(editor, address, { at: place, isReplacing: true })}
                />
            </aside>
        {/if}
    </div>
</div>
<p class="note">{say("guideNote")}</p>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    // Below this the panel stands under the page.
    $stacked: 720px;

    .chip {
        @include chip;
        white-space: nowrap;
    }

    .head {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
        align-items: center;
        margin-bottom: 16px;
    }

    // As wide as its words, or they would break into two lines. Many samples are a row to swipe on a phone.
    .head :global(.segments) {
        max-width: 100%;
        overflow-x: auto;
        scrollbar-width: none;

        > :global(button) {
            flex: 1 0 auto;
            padding-inline: 12px;
        }
    }

    .views {
        display: flex;
        flex: none;
        gap: 8px;
        align-items: center;
        max-width: 100%;
        margin-left: auto;

        // Under the examples there, so it starts where they do.
        @include narrow {
            margin-left: 0;
        }
    }

    .room {
        container-type: inline-size;
    }

    // Leaves the page just enough room for two columns beside each other on a common screen.
    .live {
        display: grid;
        grid-template-rows: auto minmax(0, 1fr);
        grid-template-columns: minmax(0, 1fr) 340px;
        min-height: 320px;
        margin-bottom: 12px;
        border: 1px solid var(--line);
        border-radius: var(--radius-lg);

        &.wide {
            grid-template-columns: minmax(0, 1fr);
        }

        @container (max-width: #{$stacked}) {
            grid-template-columns: minmax(0, 1fr);
        }
    }

    .sheet {
        min-width: 0;
        padding: 28px 24px;

        @include narrow {
            padding: 20px 16px;
        }
    }

    // Above the panel as well, since the text alone has no room for one row of tools here.
    .tools:not([hidden]) {
        grid-column: 1 / -1;
        padding: 12px 16px;
        border-bottom: 1px solid var(--line);
    }

    // Keeps its place while there are no tools above it.
    .sheet,
    aside {
        grid-row: 2;
    }

    .title {
        margin: 0 0 32px;
        font: 600 clamp(1.7rem, 3.4vw, 2.4rem) / var(--leading-title) var(--font-text);
        letter-spacing: -0.03em;
        overflow-wrap: anywhere;
    }

    aside {
        max-height: 720px;
        padding: 20px;
        border-left: 1px solid var(--line);
        overflow: auto;
        overscroll-behavior: contain;

        @container (max-width: #{$stacked}) {
            grid-row: 3;
            max-height: none;
            border-top: 1px solid var(--line);
            border-left: 0;
        }
    }

    .note {
        @include note;
    }
</style>
