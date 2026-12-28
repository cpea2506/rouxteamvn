<script lang="ts">
    import { tick } from "svelte";
    import Icon from "../lib/Icon.svelte";
    import { href } from "../lib/router.svelte.ts";
    import { FIRST, GUIDE } from "./guide.ts";
    import { STOPS, closeIntro, intro, stopOf, type Stop } from "./intro.svelte.ts";
    import { say, type StudioKey } from "./messages.ts";

    interface Props {
        /** Whether this person puts lessons on the site, or only saves them. */
        canPublish: boolean;
    }

    let { canPublish }: Props = $props();

    const WORDS: Record<Stop, { title: StudioKey; text: StudioKey }> = $derived({
        list: { title: "lessons", text: "introList" },
        page: { title: "thePage", text: "introPage" },
        details: { title: "details", text: "introDetails" },
        save: { title: canPublish ? "saveAndPublish" : "save", text: canPublish ? "introPublish" : "introSave" },
    });

    const at = $derived(intro.at ?? 0);
    const words = $derived(WORDS[stopOf() ?? "list"]);
    const isLast = $derived(at === STOPS.length - 1);

    let forward = $state<HTMLElement>();

    async function go(to: number): Promise<void> {
        const hasFocus = document.activeElement?.closest(".intro");

        intro.at = to;
        await tick();

        // The first and the last place have other buttons, so the one that was pressed can be gone.
        if (hasFocus && !document.activeElement?.closest(".intro")) {
            forward?.focus();
        }
    }
</script>

<!-- Lies beside the work and takes neither the focus nor the page, so nobody has to deal with it first. -->
<section class="intro" aria-label={say("intro")}>
    <div role="status">
        <p class="count">{say("stepOf", { n: at + 1, count: STOPS.length })}</p>
        <h2>{say(words.title)}</h2>
        <p>{say(words.text)}</p>
    </div>
    <button
        type="button"
        class="icon-button close"
        aria-label={say("dismiss")}
        data-tip={say("dismiss")}
        onclick={closeIntro}
    >
        <Icon name="close" />
    </button>
    <div class="buttons">
        {#if at}
            <button type="button" class="button ghost" onclick={() => go(at - 1)}>{say("back")}</button>
        {/if}
        {#if isLast}
            <a class="button" href={href(`${GUIDE}/${FIRST}`)} bind:this={forward} onclick={closeIntro}>
                {say("firstLesson")}
            </a>
        {:else}
            <button type="button" class="button" bind:this={forward} onclick={() => go(at + 1)}>{say("next")}</button>
        {/if}
    </div>
</section>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    .intro {
        @include floating-menu;
        position: fixed;
        bottom: 20px;
        left: 50%;
        z-index: 22;
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        gap: 14px 8px;
        width: min(400px, calc(100vw - 24px));
        padding: 16px 16px 16px 20px;
        border-radius: var(--radius-lg);
        color: var(--ink);
        transform: translateX(-50%);

        // Leaves the button for the details in sight, which it talks about.
        @include below($panel) {
            bottom: 72px;
        }
    }

    h2 {
        margin: 0 0 4px;
        font-size: var(--size-title);
    }

    p {
        margin: 0;
        font-size: var(--size-control);
        line-height: var(--leading-note);
    }

    .count {
        margin-bottom: 2px;
        color: var(--muted);
        font-size: var(--size-small);
    }

    .close {
        margin: -8px -8px 0 0;
    }

    .buttons {
        display: flex;
        grid-column: 1 / -1;
        gap: 8px;
        justify-content: flex-end;
    }
</style>
