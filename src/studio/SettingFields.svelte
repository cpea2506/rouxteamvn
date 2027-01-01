<script lang="ts">
    import { untrack } from "svelte";
    import Icon from "../lib/Icon.svelte";
    import SettingControl from "../lib/SettingControl.svelte";
    import type { PracticeAnswer } from "../lib/content/widgets.ts";
    import type { Localized } from "../lib/types.ts";
    import { i18n, said } from "../lib/i18n.svelte.ts";
    import { messages } from "../lib/messages.ts";
    import AnswersField from "./AnswersField.svelte";
    import EntryList from "./EntryList.svelte";
    import GrowingField from "./GrowingField.svelte";
    import { moved } from "./drag.ts";
    import LinkField from "./LinkField.svelte";
    import Self from "./SettingFields.svelte";
    import type { LessonLink } from "./shared/lessons.ts";
    import { say } from "./messages.ts";
    import { isControl, isUsual, isWrong, leavesOf, tidiedAll, type Field, type Fields } from "./shared/forms.ts";

    type Content = Record<string, unknown>;

    interface Props {
        fields: Fields;
        content: Content;
        /** Lessons to choose from, for fields that lead to one. */
        lessons?: LessonLink[];
        /** Where these fields are in the page, which tells one step of undo from the next. */
        place?: string;
        onchange: (content: Content, place: string) => void;
    }

    let { fields, content, lessons = [], place = "", onchange }: Props = $props();

    const set = (key: string, value: unknown, at = `${place}${key}`) => onchange({ ...content, [key]: value }, at);

    /** Changes a lesson and drops the answers of the one before, which it does not have. */
    function chooseLesson(key: string, path: string): void {
        const answers = Object.entries(fields).flatMap(([name, field]) =>
            field.type === "answers" && field.of === key ? [[name, []]] : [],
        );

        onchange({ ...content, [key]: path, ...(Object.fromEntries(answers) as Content) }, `${place}${key}`);
    }

    /** Changes which entries a list has, always as a step of undo of its own. */
    const setList = (key: string, entries: Content[]) => set(key, entries, `${place}${key} ${crypto.randomUUID()}`);

    /** Returns the short words of an entry, or else its first ones, which name it while it is closed. */
    const nameOf = (list: Fields, entry: Content): string => {
        const texts = leavesOf(list, entry).flatMap(({ field, value }) => {
            const written =
                field.type === "words"
                    ? said(value as Localized<string>)
                    : field.type === "lesson"
                      ? lessons.find(({ path }) => path === value)?.title[i18n.locale]
                      : field.type === "text" && value;

            return typeof written === "string" && written ? [{ written, isShort: field.isShort }] : [];
        });

        const short = texts.filter(({ isShort }) => isShort);

        return (short.length ? short : texts.slice(0, 1)).map(({ written }) => written).join(" · ");
    };

    /** The name of the part above already tells what its only list is. */
    const isAlone = $derived(
        place === "widget." && Object.values(fields).filter(({ type }) => type === "list").length === 1,
    );

    const entriesOf = (key: string) => content[key] as Content[];

    /** A new part shows its first entry to fill in at once, which is only kept when something is written. */
    const isBlank = (key: string): boolean => place === "widget." && !entriesOf(key).length;

    const shown = $derived(Object.entries(fields).filter(([, { when }]) => !when || when(content)));
    const basic = $derived(shown.filter(([, { isAdvanced }]) => !isAdvanced));
    const advanced = $derived(shown.filter(([, { isAdvanced }]) => isAdvanced));

    /** Open from the start where something in it was chosen, so no setting works unseen. */
    let isMoreOpen = $state(untrack(() => advanced.some(([key, field]) => !isUsual(field, content[key]))));

    /** Tells whether a field needs the full row. */
    const isWide = (field: Field): boolean =>
        field.type === "words" ? !field.isShort : !["text", "lesson"].includes(field.type);
</script>

{#snippet name({ label, isRequired }: Field)}
    <span>
        {say(label)}{#if isRequired}{" "}<span class="star" aria-hidden="true">*</span>{/if}
    </span>
{/snippet}

{#snippet help({ help: text }: Field)}
    {#if text}<p class="help">{say(text)}</p>{/if}
{/snippet}

{#snippet one(key: string, field: Field)}
    {const value = $derived(content[key])}
    {const isBad = $derived(isWrong(field, value))}
    {#if field.type === "list"}
        {const isFirst = $derived(isBlank(key))}
        {const entries = $derived(isFirst ? [tidiedAll(field.fields, {})] : entriesOf(key))}
        <section class={{ part: !place }}>
            {#if !isAlone}<h2>{say(field.label)}</h2>{/if}
            {@render help(field)}
            <EntryList
                names={entries.map((entry) => nameOf(field.fields, entry))}
                opened={untrack(() => (place === "widget." && entries.length === 1 ? 0 : undefined))}
                onadd={isFirst ? undefined : () => setList(key, [...entries, tidiedAll(field.fields, {})])}
                onmove={(from, to) => setList(key, moved(entries, from, to))}
                onremove={isFirst
                    ? undefined
                    : (at) =>
                          setList(
                              key,
                              entries.filter((_, i) => i !== at),
                          )}
            >
                {#snippet children(i)}
                    {const entry = $derived(entries[i])}
                    {#if entry}
                        <Self
                            fields={field.fields}
                            content={entry}
                            {lessons}
                            place={`${place}${key}.${i}.`}
                            onchange={(next, at) =>
                                set(
                                    key,
                                    entries.map((each, j) => (i === j ? next : each)),
                                    at,
                                )}
                        />
                    {/if}
                {/snippet}
            </EntryList>
        </section>
    {:else if field.type === "answers"}
        <div class="field wide">
            {@render name(field)}
            <AnswersField
                source={content[field.of] as string}
                answers={value as PracticeAnswer[]}
                place={`${place}${key}.`}
                onchange={(answers, at) => set(key, answers, at)}
            />
        </div>
    {:else if isControl(field)}
        <SettingControl
            setting={field}
            {value}
            only={field.only?.(content)}
            isIdle={field.isIdle?.(content)}
            {say}
            onchange={(next) => set(key, next)}
        />
    {:else}
        <label class={{ wide: isWide(field) }}>
            {@render name(field)}
            {#if field.type === "words"}
                {const words = $derived(value as Localized<string>)}
                <!-- An empty field shows what readers see instead, such as the other language or the usual words. -->
                <GrowingField
                    aria-invalid={isBad}
                    placeholder={said(words) || (field.standard ? messages[i18n.locale][field.standard] : undefined)}
                    bind:value={() => words[i18n.locale], (text) => set(key, { ...words, [i18n.locale]: text })}
                />
            {:else if field.type === "lesson"}
                <select
                    aria-invalid={isBad}
                    {value}
                    onchange={({ currentTarget }) => chooseLesson(key, currentTarget.value)}
                >
                    {#if isBad}<option value="">{say("choose")}</option>{/if}
                    {#each lessons as { path, title } (path)}
                        <option value={path}>{title[i18n.locale]}</option>
                    {/each}
                </select>
            {:else if field.type === "link"}
                <LinkField value={value as string} {lessons} isWrong={isBad} onchange={(href) => set(key, href)} />
            {:else}
                <GrowingField aria-invalid={isBad} bind:value={() => value as string, (text) => set(key, text)} />
            {/if}
            {@render help(field)}
        </label>
    {/if}
{/snippet}

<div class="fields">
    {#each basic as [key, field] (key)}{@render one(key, field)}{/each}
    {#if advanced.length}
        <button type="button" class="more" aria-expanded={isMoreOpen} onclick={() => (isMoreOpen = !isMoreOpen)}>
            <Icon name="chevron" size={16} />{say("advanced")}
        </button>
        {#if isMoreOpen}
            {#each advanced as [key, field] (key)}{@render one(key, field)}{/each}
        {/if}
    {/if}
</div>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    .fields {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr));
        gap: calc(16px * var(--room, 1));
        align-items: start;
        width: 100%;
    }

    section,
    .wide,
    .more {
        grid-column: 1 / -1;
    }

    section {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: 14px;
    }

    // Only between the parts of a page, and not between the lists inside one.
    .part:not(:first-child) {
        padding-top: 28px;
        border-top: 1px solid var(--line);
    }

    h2 {
        margin: 0;
        font-size: var(--size-lead);
        font-weight: 600;
    }

    label,
    .field {
        @include labelled;
    }

    .help {
        margin: 4px 0 0;
        color: var(--muted);
        font-size: var(--size-small);
        line-height: var(--leading-note);
    }

    .more {
        display: flex;
        gap: 6px;
        align-items: center;
        justify-self: start;
        min-height: 36px;
        padding: 0;
        border: 0;
        background: none;
        color: var(--muted);
        font-size: var(--size-control);
        cursor: pointer;

        @include finger;

        :global(svg) {
            transform: rotate(-90deg);
            transition: transform var(--quick) var(--ease);
        }

        &[aria-expanded="true"] :global(svg) {
            transform: none;
        }

        @include hover-capable {
            &:hover {
                color: var(--ink);
            }
        }
    }

    select {
        @include dropdown;
    }
</style>
