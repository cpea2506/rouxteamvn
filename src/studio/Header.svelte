<script lang="ts">
    import type { Snippet } from "svelte";
    import Brand from "../lib/Brand.svelte";
    import Languages from "../lib/Languages.svelte";
    import PaneButton from "../lib/PaneButton.svelte";
    import { STUDIO_NAME } from "../lib/identity.ts";
    import type { LessonPane } from "../lib/lesson-pane.svelte.ts";
    import State from "./State.svelte";
    import type { Alert } from "./failures.ts";
    import type { PageLink } from "./shared/lessons.ts";
    import { say, type StudioKey } from "./messages.ts";
    import type { Stop } from "./intro.svelte.ts";
    import { keysOf } from "./preferences.svelte.ts";

    interface Props {
        site: string;
        link: PageLink | undefined;
        /** Where readers find the page. */
        address: string;
        status: StudioKey | undefined;
        /** What keeps a draft from saving itself. */
        obstacle: Alert | undefined;
        isPublisher: boolean;
        pane: LessonPane;
        /** Whether something is open that is never saved, such as the guide. */
        isPlain: boolean;
        /** Whether the lesson must not be sent now, as while it is being saved. */
        isLocked: boolean;
        isDirty: boolean;
        canPublish: boolean;
        onsave: () => void;
        onreview: () => void;
        /** Which place of Studio is being introduced. */
        stop: Stop | undefined;
        /** Who else has Studio open. */
        crowd: Snippet;
    }

    let {
        site,
        link,
        address,
        status,
        obstacle,
        isPublisher,
        pane,
        isPlain,
        isLocked,
        isDirty,
        canPublish,
        onsave,
        onreview,
        stop,
        crowd,
    }: Props = $props();
</script>

<header data-bar>
    <PaneButton {pane} class={stop === "list" ? "shown" : undefined} />
    <Brand href={site} label={STUDIO_NAME}>
        <span class="name">
            Roux <span class="long">Team VN</span> <span class="muted">Studio</span>
        </span>
    </Brand>

    <div class="actions">
        <span class="status" role="status">
            {#if status && !isPlain}<State {status} obstacle={isDirty ? obstacle : undefined} />{/if}
        </span>
        {#if isPlain}
            <!-- The lesson that is open behind it cannot be seen, so nothing here acts on it. -->
        {:else if !isPublisher && (isDirty || (link && link.draft !== link.published))}
            <button type="button" class="chip" disabled={isLocked} onclick={onreview}>{say("preview")}</button>
        {:else}
            <a
                class={["chip", { spare: isPublisher }]}
                href={address}
                target="_blank"
                style:visibility={link?.published ? undefined : "hidden"}
            >
                {say("openPage")}
            </a>
        {/if}
        {#if !isPlain}
            <button
                type="button"
                class={["button", { ghost: isPublisher, shown: stop === "save" }]}
                disabled={!isDirty || isLocked}
                data-tip={keysOf("save")}
                onclick={onsave}
            >
                {say("save")}
            </button>
        {/if}
        {#if isPublisher && !isPlain}
            <button
                type="button"
                class={["button", { shown: stop === "save" }]}
                disabled={!canPublish || isLocked}
                onclick={onreview}
            >
                <span class="whole">{say("review")}</span><span class="short">{say("publish")}</span>
            </button>
        {/if}
        <!-- Last, so they stay in place on a page without the buttons before them. -->
        <div class="crowd">{@render crowd()}</div>
        <div class="languages"><Languages /></div>
    </div>
</header>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    header {
        position: sticky;
        top: 0;
        z-index: 30;
        display: flex;
        gap: 12px;
        align-items: center;
        height: var(--topbar);
        padding: 0 20px;
        container: bar / inline-size;

        @include glass(var(--bg), 88%);
    }

    .actions {
        display: flex;
        gap: 12px;
        align-items: center;
        margin-left: auto;

        .button {
            @include small-button;
            font-size: var(--size-control);
            white-space: nowrap;
        }
    }

    // Quieter than the buttons that change something.
    .chip {
        @include chip;
        font-size: var(--size-control);
        text-decoration: none;
        white-space: nowrap;
    }

    .short {
        display: none;
    }

    // The name leads to the site as well.
    @include cramped(66rem) {
        .spare,
        .whole {
            display: none;
        }

        .short {
            display: inline;
        }
    }

    // The name gives way in two steps, so the buttons always fit beside it.
    @include cramped(60rem) {
        .long {
            display: none;
        }
    }

    @include cramped(56rem) {
        .name {
            display: none;
        }

        // The logo alone is narrower than a finger, so its target reaches under the status beside it.
        header > :global(.brand) {
            @include touch {
                margin-right: -24px;
            }
        }
    }

    // The list of lessons has it here, where there is room.
    @include below($bar) {
        .crowd {
            display: none;
        }

        header {
            gap: 6px;
            padding: 0 8px;
        }

        .actions {
            gap: 6px;
        }

        .actions .button {
            padding-inline: 12px;
        }
    }

    // Saving and publishing matter more here, and the preview still has the switch.
    @include cramped(18rem) {
        .languages {
            display: none;
        }
    }

    @include below(360px) {
        header,
        .actions {
            gap: 4px;
            padding: 0 2px;
        }

        .actions :is(.button, .chip) {
            padding-inline: 8px;
        }
    }

    .shown,
    header > :global(.shown) {
        @include shown;
        outline-offset: 2px;
    }
</style>
