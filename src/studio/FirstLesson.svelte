<script lang="ts">
    import Icon from "../lib/Icon.svelte";
    import { i18n, said } from "../lib/i18n.svelte.ts";
    import { localized, type Localized } from "../lib/types.ts";
    import type { WidgetSite } from "../lib/widgets/site.ts";
    import Bench from "./Bench.svelte";
    import NewLesson from "./NewLesson.svelte";
    import Told from "./Told.svelte";
    import type { LessonEditor } from "./editor.svelte.ts";
    import { STEPS } from "./first.ts";
    import { progress, startAgain } from "./first.svelte.ts";
    import type { LessonLink } from "./shared/lessons.ts";
    import { say } from "./messages.ts";

    interface Props {
        /** Holds the trial while somebody looks at another page, and is never saved. */
        editor: LessonEditor;
        lessons: LessonLink[];
        site: WidgetSite;
        /** Asks for the name of a lesson that is kept. */
        onreal: () => void;
    }

    let { editor, lessons, site, onreal }: Props = $props();

    let dialog = $state<NewLesson>();
    let forward = $state<HTMLButtonElement>();
    /** The page as readers see it can be left again, while its step stays done. */
    let isRead = $state(false);

    const trial = $derived({
        lesson: editor.path && editor.state.doc ? editor.lesson() : undefined,
        hasPlayed: progress.hasPlayed,
        hasRead: progress.hasRead,
    });

    const done = $derived(STEPS.map((step) => step.isDone(trial)));
    const step = $derived(STEPS[progress.at]);
    const isLast = $derived(progress.at === STEPS.length - 1);

    /** Opens the trial under its name, with the same dialog that makes a real lesson. */
    function create(title: Localized<string>): Promise<boolean> {
        editor.open({ path: "first", version: "", title, banner: localized(() => ""), blocks: [] }, i18n.locale);
        // The button that opened the dialog is gone with the empty page, and the dialog still has to close.
        requestAnimationFrame(() => forward?.focus());

        return Promise.resolve(true);
    }

    function reset(): void {
        editor.close();
        startAgain();
        isRead = false;
    }
</script>

<ol class="steps">
    {#each STEPS as { name }, i}
        <li>
            <button
                type="button"
                class={{ active: i === progress.at }}
                aria-current={i === progress.at ? "step" : undefined}
                onclick={() => (progress.at = i)}
            >
                <span class={["mark", { done: done[i] }]}>
                    {#if done[i]}<Icon name="check" size={14} /><span class="unseen">{say("done")}</span>{:else}{i +
                            1}{/if}
                </span>
                {said(name)}
            </button>
        </li>
    {/each}
</ol>

{#if step}
    <section class="step" aria-labelledby="step">
        <div class="told">
            <h2 id="step">
                <small>{say("stepOf", { n: progress.at + 1, count: STEPS.length })}</small>
                {said(step.name)}
            </h2>
            <p>
                <Told text={step.how} />
                {#if step.moves}<code>{step.moves}</code>{/if}
            </p>
            <p class="result"><strong>{say("whatHappens")}:</strong> <Told text={step.result} /></p>
        </div>
        <div class="buttons">
            <button type="button" class="button ghost" disabled={!progress.at} onclick={() => (progress.at -= 1)}>
                {say("back")}
            </button>
            <button
                type="button"
                class={["button", { ghost: !done[progress.at] }]}
                bind:this={forward}
                disabled={isLast}
                onclick={() => (progress.at += 1)}
            >
                {say("next")}
            </button>
        </div>
    </section>
{/if}

<div class="finished" role="status">
    {#if done.every(Boolean)}
        <p><strong>{say("firstDone")}</strong> {say("firstDoneNote")}</p>
        <button type="button" class="button" onclick={onreal}>{say("makeReal")}</button>
    {/if}
</div>

<div
    role="none"
    {@attach (area) => {
        const played = () => (progress.hasPlayed = true);

        area.addEventListener("cube-play", played);

        return () => area.removeEventListener("cube-play", played);
    }}
>
    <Bench
        {editor}
        {lessons}
        {site}
        bind:isRead={() => isRead, (next) => ((isRead = next), (progress.hasRead ||= next))}
        hasTools
        hasPanel
        hasTitle
        oncube={() => editor.addCube()}
        onreset={reset}
    >
        {#snippet empty()}
            {#if !editor.path}
                <button type="button" class="button" onclick={() => dialog?.ask()}>
                    <Icon name="plus" size={18} />{say("newLesson")}
                </button>
            {/if}
        {/snippet}
    </Bench>
</div>

<NewLesson bind:this={dialog} {lessons} oncreate={create} />

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    .steps {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
        margin: 0 0 12px -8px;
        padding: 0;
        list-style: none;

        button {
            display: flex;
            gap: 8px;
            align-items: center;
            min-height: 36px;
            padding: 0 12px 0 8px;
            border: 0;
            border-radius: var(--radius-full);
            background: none;
            color: var(--muted);
            font-size: var(--size-small);
            cursor: pointer;

            @include pressable;

            &.active {
                background: var(--wash);
                color: var(--ink);
                font-weight: 600;
            }

            @include hover-capable {
                &:hover {
                    color: var(--ink);
                }
            }

            @include finger;
        }
    }

    .mark {
        display: grid;
        place-items: center;
        width: 22px;
        height: 22px;
        border: 1px solid var(--line-strong);
        border-radius: 50%;
        font-size: var(--size-tiny);
        font-weight: 600;

        &.done {
            border-color: var(--ink);
            background: var(--ink);
            color: var(--bg);
        }
    }

    .unseen {
        @include unseen;
    }

    // Stays in sight while somebody works in the page below, where there is room for both.
    .step {
        position: sticky;
        top: calc(var(--topbar) + 8px);
        z-index: 21;
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        gap: 12px 32px;
        align-items: end;
        margin-bottom: 20px;
        padding: 18px 20px;
        border: 1px solid var(--line-strong);
        border-radius: var(--radius-lg);
        background: var(--surface);

        @include below($panel) {
            position: static;
            grid-template-columns: minmax(0, 1fr);
        }

        h2 {
            margin: 0 0 6px;
            font-size: var(--size-title);
        }

        small {
            display: block;
            margin-bottom: 2px;
            color: var(--muted);
            font-size: var(--size-small);
            font-weight: 400;
        }

        p {
            margin: 0;
            line-height: var(--leading-short);
        }
    }

    code {
        margin-left: 4px;
        padding: 3px 8px;
        border-radius: var(--radius-small);
        background: var(--wash);
        font-family: var(--font-mono);
        white-space: nowrap;
        user-select: all;
    }

    .result {
        color: var(--muted);
        font-size: var(--size-control);
    }

    .buttons {
        display: flex;
        gap: 8px;
    }

    .button :global(svg) {
        margin-right: 6px;
    }

    .finished {
        display: flex;
        flex-wrap: wrap;
        gap: 12px 20px;
        align-items: center;
        justify-content: space-between;

        &:not(:empty) {
            margin-bottom: 20px;
        }

        p {
            margin: 0;
            line-height: var(--leading-short);
        }
    }
</style>
