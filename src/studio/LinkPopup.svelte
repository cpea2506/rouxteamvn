<script lang="ts">
    import { untrack } from "svelte";
    import { i18n } from "../lib/i18n.svelte.ts";
    import { targetOf } from "../lib/links.ts";
    import { REPORT_LINK } from "../lib/report.ts";
    import { linkTo } from "../lib/router.svelte.ts";
    import { barsEnd, isBehindBars } from "../lib/scroll.ts";
    import { dropLink, linkAt, setLink, startLink, waitingText, type LinkRange } from "./commands.ts";
    import type { LessonEditor } from "./editor.svelte.ts";
    import { addressOf, type LessonLink } from "./lessons.ts";
    import LinkForm from "./LinkForm.svelte";
    import { say } from "./messages.ts";

    interface Props {
        editor: LessonEditor;
        lessons: LessonLink[];
    }

    let { editor, lessons }: Props = $props();

    /** Height of the popup with its gap, which a scrolled page may no longer have above the link. */
    const ROOM = 64;

    let panel = $state<HTMLDivElement>();
    /** Whether the writer is in the text or in here. */
    let isNear = $state(false);
    let isHidden = $state(false);
    /** Start of the link that Escape was pressed on, which stays alone until the cursor has left it. */
    let closed = $state<number>();
    /** The last link, which still shows while the popup closes. */
    let shown = $state.raw<LinkRange>();

    let bars = $state(0);
    /** Counts the openings, so a form that closed with an address in it starts empty. */
    let openings = $state(0);

    const waiting = $derived(waitingText(editor.state));
    const link = $derived(waiting ?? linkAt(editor.state));
    const at = $derived(link?.from);
    const isOpen = $derived(Boolean(waiting) || (isNear && !isHidden && at !== undefined && at !== closed));

    const name = $derived.by(() => {
        const { href = "" } = shown ?? {};
        const target = targetOf(href);
        const title = lessons.find(({ path }) => target && addressOf(path) === `/${target.path}`)?.title;

        if (!title) {
            return href.replace(/^https?:\/\/(www\.)?/, "");
        }

        return `${title[i18n.locale] || title.vi}${target?.anchor ? " › …" : ""}`;
    });

    const hasFocus = (element?: Element): boolean => Boolean(element?.contains(document.activeElement));
    const look = (): void => void (isNear = hasFocus(editor.view?.dom) || hasFocus(panel));

    function onLeave({ target }: FocusEvent): void {
        const wasHere = panel?.contains(target as Node);

        // The focus is nowhere for a moment while it moves.
        setTimeout(() => {
            look();

            if (wasHere && waiting && !hasFocus(panel)) {
                editor.run(dropLink, false);
            }
        });
    }

    function change(href?: string): void {
        if (shown) {
            editor.run(setLink(shown, href));
        }
    }

    // The text answers Escape before the page would, so the popup has to hear it first.
    function onKeydown(event: KeyboardEvent): void {
        if (event.key === "Escape" && isOpen && !document.querySelector(".menu:popover-open")) {
            event.preventDefault();
            event.stopPropagation();
            closed = waiting ? undefined : at;
            editor.run(dropLink);
        }
    }

    /** Steps aside before it covers the toolbar, but never with an address that is being written. */
    function onScroll(): void {
        if (link && !waiting) {
            isHidden = isBehindBars(editor.view?.dom.querySelector(".at-link"), ROOM);
        }
    }

    $effect(() => {
        if (link) {
            shown = link;
        }
    });

    // Another link starts afresh, while what others save leaves this one as it is.
    $effect(() => {
        isHidden = false;

        if (at !== closed) {
            closed = undefined;
        }
    });

    $effect(() => {
        if (isOpen) {
            bars = barsEnd();
            untrack(() => (openings += 1));
        }

        panel?.togglePopover(isOpen);
    });
</script>

<svelte:window onkeydowncapture={onKeydown} onscroll={onScroll} />
<svelte:document onfocusin={look} onfocusout={onLeave} />

<div
    class="link"
    popover="manual"
    role="group"
    aria-label={say("link")}
    tabindex="-1"
    style:--bars={`${bars}px`}
    bind:this={panel}
>
    {#if shown && (waiting || !shown.href)}
        {#key openings}<LinkForm href={shown.href || undefined} {lessons} onapply={change} />{/key}
    {:else if shown}
        <div class="row">
            {#if shown.href === REPORT_LINK}
                <span class="name">{say("reportForm")}</span>
            {:else}
                <a class="name" {...linkTo(shown.href)} target="_blank" data-tip={shown.href}>{name}</a>
            {/if}
            <button type="button" class="chip" onclick={() => editor.run(startLink, false)}>{say("changeLink")}</button>
            <button type="button" class="chip" onclick={() => change()}>{say("noLink")}</button>
        </div>
    {/if}
</div>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    .link {
        @include beside-button;
        position-anchor: --link;
        @include above-words(top right);
        outline: none;

        :global(.form) {
            display: grid;
            gap: 8px;
            width: 280px;
            max-width: 100%;
            padding: 8px;
        }
    }

    .row {
        display: flex;
        gap: 6px;
        align-items: center;
    }

    .name {
        overflow: hidden;
        min-width: 0;
        padding: 0 8px;
        font-size: var(--size-control);
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    a {
        @include text-link;
    }

    .chip {
        @include chip;
        flex: none;
    }
</style>
