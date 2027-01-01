<script lang="ts">
    import { answersIn, type Answers } from "../lib/content/trainer.ts";
    import type { PracticeAnswer } from "../lib/content/widgets.ts";
    import { said } from "../lib/i18n.svelte.ts";
    import EntryList from "./EntryList.svelte";
    import SettingFields from "./SettingFields.svelte";
    import { store } from "./client.ts";
    import { say } from "./messages.ts";
    import { ANSWER, tidiedAll } from "./shared/forms.ts";
    import { bundleOf } from "./shared/pages.ts";

    interface Props {
        /** Lesson whose headings or cubes name the answers. */
        source: string;
        answers: PracticeAnswer[];
        place: string;
        onchange: (answers: PracticeAnswer[], place?: string) => void;
    }

    let { source, answers, place, onchange }: Props = $props();

    /** What the lesson offers, once it is known. */
    let offered = $state.raw<Answers>();
    let hasFailed = $state(false);
    /** Counted up to ask the lesson again. */
    let tries = $state(0);

    // Any change to the form passes the same path again, which must not load the lesson anew.
    const path = $derived(source);
    const chosen = $derived(answers.map(({ name }) => name));
    const known = $derived(offered ? [...offered.headings, ...offered.names] : chosen);

    const parts = $derived([
        { label: "answersHeadings", names: offered?.headings ?? [] },
        { label: "answersNames", names: offered?.names ?? [] },
        // An answer the lesson does not have can still be taken off.
        { label: "answersMissing", names: chosen.filter((each) => !known.includes(each)) },
    ] as const);

    /** The words of an answer, without its name, which comes from the lesson. */
    const { name: _name, ...WORDS } = ANSWER;

    $effect(() => {
        const opened = path;
        let isCurrent = true;

        void tries;
        offered = undefined;
        hasFailed = false;

        if (opened) {
            store.open(opened).then(
                (lesson) => {
                    if (isCurrent) {
                        offered = answersIn(bundleOf(opened, lesson).page);
                    }
                },
                () => (hasFailed = isCurrent),
            );
        }

        return () => (isCurrent = false);
    });

    /** Keeps the answers in the order of the lesson, whichever was ticked first. */
    function toggle(name: string, isOn: boolean): void {
        const all = [...new Set([...known, ...chosen])].filter((each) =>
            each === name ? isOn : chosen.includes(each),
        );

        onchange(
            all.map(
                (each) =>
                    answers.find((answer) => answer.name === each) ??
                    (tidiedAll(ANSWER, { name: each }) as unknown as PracticeAnswer),
            ),
        );
    }
</script>

{#each parts as { label, names } (label)}
    {#if names.length}
        <div class="answers" role="group" aria-label={say(label)}>
            <span>{say(label)}</span>
            {#each names as name (name)}
                <label>
                    <input
                        type="checkbox"
                        checked={chosen.includes(name)}
                        onchange={({ currentTarget }) => toggle(name, currentTarget.checked)}
                    />
                    {name}
                </label>
            {/each}
        </div>
    {/if}
{/each}
{#if hasFailed}
    <p role="alert">
        {say("answersFailed")}
        <button type="button" onclick={() => (tries += 1)}>{say("tryAgain")}</button>
    </p>
{:else if path && !offered}
    <p role="status">{say("answersLoading")}</p>
{:else if !path}
    <p>{say("answersFirst")}</p>
{:else if !known.length}
    <p>{say("answersNone")}</p>
{/if}
{#if answers.length}
    <div class="texts">
        <span>{say("answerWords")}</span>
        <EntryList names={answers.map(({ name, label }) => (said(label) ? `${said(label)} (${name})` : name))}>
            {#snippet children(i)}
                {const answer = $derived(answers[i])}
                {#if answer}
                    <SettingFields
                        fields={WORDS}
                        content={{ ...answer }}
                        place={`${place}${i}.`}
                        onchange={(next, at) =>
                            onchange(
                                answers.map((each, j) => (i === j ? (next as unknown as PracticeAnswer) : each)),
                                at,
                            )}
                    />
                {/if}
            {/snippet}
        </EntryList>
    </div>
{/if}

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    .answers {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 4px 24px;
        align-items: center;
    }

    span {
        grid-column: 1 / -1;
        color: var(--muted);
        font-size: var(--size-small);
    }

    label {
        @include check;
    }

    // As high as one row of answers, so the fields below stay where they are while the lesson loads.
    p {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 12px;
        align-items: center;
        min-height: $finger;
        margin: 0;
        color: var(--muted);
        font-size: var(--size-small);
    }

    button {
        @include chip;
    }

    .texts {
        display: grid;
        gap: 6px;
        margin-top: 12px;
    }
</style>
