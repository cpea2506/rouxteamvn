<script lang="ts">
    import { NodeSelection, TextSelection } from "prosemirror-state";
    import { tick, untrack } from "svelte";
    import type { IconName } from "../lib/Icon.svelte";
    import { i18n, said } from "../lib/i18n.svelte.ts";
    import { sectionColor } from "../lib/sections.ts";
    import { localized } from "../lib/types.ts";
    import type { WidgetSite } from "../lib/widgets/site.ts";
    import { OWN_PAGES } from "./addresses.ts";
    import Bench from "./Bench.svelte";
    import FirstLesson from "./FirstLesson.svelte";
    import Properties from "./Properties.svelte";
    import Segments from "../lib/Segments.svelte";
    import Tabs from "./Tabs.svelte";
    import Told from "./Told.svelte";
    import TopicNav from "./TopicNav.svelte";
    import type { LessonEditor } from "./editor.svelte.ts";
    import { CHAPTERS, ENTRIES, type Sample } from "./guide.ts";
    import { CASES } from "./guide-cases.ts";
    import { PART_ICONS } from "./icons.ts";
    import type { LessonLink } from "./lessons.ts";
    import { say } from "./messages.ts";
    import { nodes } from "./schema.ts";
    import { FIRST, slugOf, type Topic } from "./topics.ts";
    import { findPicture } from "./widgets.ts";

    interface Props {
        /** An editor of its own, whose lesson is never saved. */
        editor: LessonEditor;
        /** Another one for the first lesson, which stays while other topics are open. */
        trial: LessonEditor;
        /** Which topic is shown, by the last part of its address. */
        id: string;
        lessons: LessonLink[];
        site: WidgetSite;
        /** Whether the reader is an administrator, who has more to know. */
        isPublisher: boolean;
        /** Asks for the name of a lesson that is kept. */
        onreal: () => void;
        /** Shows the main places of Studio once more. */
        onintro: () => void;
    }

    let { editor, trial, id, lessons, site, isPublisher, onreal, onintro }: Props = $props();

    const ICONS: Record<Topic, IconName> = {
        ...PART_ICONS,
        text: "bold",
        link: "link",
        list: "bullets",
        cube: "cube",
        arrow: "arrow-right",
        columns: "columns",
        steps: "steps",
        motion: "play",
        picture: "picture",
        embed: "embed",
        values: "stats",
        page: "note",
        blocks: "grip",
        languages: "globe",
        lessons: "menu",
        publish: "up",
        people: "people",
        reports: "mail",
        stats: "stats",
        tasks: "check",
        account: "person",
        site: "settings",
    };

    const isTold = ({ isForAdmins }: { isForAdmins?: boolean }): boolean => isPublisher || !isForAdmins;

    const entries = $derived(ENTRIES.filter(isTold));
    const entry = $derived(entries.find((each) => slugOf(each.id) === id));

    const chapters = $derived([
        { name: "", topics: [{ id: FIRST, name: say("firstLesson"), icon: "steps" as IconName }] },
        ...CHAPTERS.map(({ name, topics }) => ({
            name: said(name),
            topics: topics.flatMap((topic) =>
                entries
                    .filter(({ id }) => id === topic)
                    .map((each) => ({ id: slugOf(each.id), name: said(each.name), icon: ICONS[each.id] })),
            ),
        })),
    ]);

    /** Whether there is something to try. A picture has to be found for it first. */
    const hasBench = $derived(Boolean(entry && (entry.samples.length || entry.id === "picture")));
    const properties = $derived(entry?.properties.filter(isTold) ?? []);
    const cases = $derived(entry ? CASES[entry.id].filter(isTold) : []);

    /** Which sample is shown, where every topic starts with its first. */
    let at = $derived.by(() => {
        void id;

        return 0;
    });

    let isRead = $state(false);
    /** Whether the topic is tried instead of read. Stays as it is from one topic to the next. */
    let isTrying = $state(false);
    let picture = $state<string>();

    /** A picture has to be one that is there, so its sample is made from one of the lessons. */
    const samples = $derived.by((): Sample[] => {
        if (entry?.id !== "picture") {
            return entry?.samples ?? [];
        }

        return picture
            ? [
                  {
                      name: { vi: "Mặc định", en: "Default" },
                      blocks: [{ type: "image", file: picture, alt: { vi: "Hình mẫu", en: "Sample" }, size: "small" }],
                  },
              ]
            : [];
    });

    const sample = $derived(samples[at] ?? samples[0]);

    /** Selects what the sample is about, so its settings are open from the start. */
    function select(): void {
        const { doc } = editor.state;
        let found: number | undefined;

        doc.descendants((node, pos) => {
            if (found === undefined && node.isAtom && !node.isInline && doc.firstChild?.type !== nodes.columns) {
                found = pos;
            }

            return found === undefined;
        });

        editor.hasCursor = true;
        editor.run((state, dispatch) => {
            dispatch?.(
                state.tr.setSelection(
                    found === undefined
                        ? TextSelection.near(state.doc.resolve(1))
                        : NodeSelection.create(state.doc, found),
                ),
            );

            return true;
        }, false);
    }

    /** Changes between reading and trying, which are two pages in one place and start at their top. */
    function show(next: boolean): void {
        isTrying = next;
        scrollTo(0, 0);
    }

    async function reset(): Promise<void> {
        isRead = false;
        editor.open(
            {
                path: "guide",
                version: "",
                title: entry?.name ?? localized(() => ""),
                banner: localized(() => ""),
                blocks: sample?.blocks ?? [],
            },
            i18n.locale,
        );
        await tick();
        select();
    }

    $effect(() => {
        if (sample) {
            untrack(() => void reset());
        }
    });

    $effect(() => {
        if (entry?.id === "picture" && !picture) {
            untrack(() => void findPicture(lessons).then((file) => (picture = file)));
        }
    });
</script>

<div class="guide" style:--accent={sectionColor(undefined)}>
    <TopicNav label={say("guide")} base={OWN_PAGES.guide} {chapters} current={entry ? slugOf(entry.id) : FIRST} />

    <div class="topic">
        {#if !entry}
            <h1>{say("firstLesson")}</h1>
            <p class="purpose">{say("firstLessonNote")}</p>
            <button type="button" class="chip intro" onclick={onintro}>{say("replayIntro")}</button>
            <FirstLesson editor={trial} {lessons} {site} {onreal} />
        {:else}
            {#if hasBench}
                <div class="views">
                    <Segments
                        label={say("guide")}
                        options={[
                            { value: 0, label: say("guideText") },
                            { value: 1, label: say("tryIt") },
                        ]}
                        value={Number(isTrying)}
                        onpick={(next) => show(Boolean(next))}
                    />
                </div>
            {/if}
            <h1>{said(entry.name)}</h1>
        {/if}

        {#if entry}
            <!-- What somebody comes here for, which is not what they need while they try it. -->
            <div hidden={hasBench && isTrying}>
                <p class="purpose">{said(entry.purpose)}</p>
                <section>
                    <h2>{say("whenToUse")}</h2>
                    <p><Told text={entry.when} /></p>
                </section>
                {#if properties.length}
                    <section>
                        <h2>{say("properties")}</h2>
                        <Properties {properties} />
                    </section>
                {/if}
                <section class="steps">
                    <div>
                        <h2>{say("howTo")}</h2>
                        <ol>
                            {#each entry.steps.filter(isTold) as step}<li><Told text={step} /></li>{/each}
                        </ol>
                    </div>
                    <div>
                        <h2>{say("whatHappens")}</h2>
                        <p><Told text={entry.result} /></p>
                    </div>
                </section>
                <section>
                    <h2>{say("specialCases")}</h2>
                    <dl>
                        {#each cases as { when, then }}
                            <div>
                                <dt><Told text={when} /></dt>
                                <dd><Told text={then} /></dd>
                            </div>
                        {/each}
                    </dl>
                </section>
            </div>
            {#if hasBench}
                <!-- Stays while the guide is read, so nothing that was tried is lost. -->
                <div class="trial" hidden={!isTrying}>
                    <Bench
                        {editor}
                        {lessons}
                        {site}
                        bind:isRead
                        hasTools={Boolean(entry.isInText)}
                        hasPanel={!entry.isInText}
                        hasPage={Boolean(entry.isPage)}
                        oncube={() => editor.addCube()}
                        onreset={reset}
                    >
                        {#snippet lead()}
                            {#if samples.length > 1}
                                <Tabs
                                    label={say("samples")}
                                    options={samples.map(({ name }, i) => ({ value: i, label: said(name) }))}
                                    value={at}
                                    onpick={(i) => (at = i)}
                                />
                            {/if}
                        {/snippet}
                        {#snippet empty()}
                            {#if entry.id === "picture" && !picture}<p class="note">{say("noPictures")}</p>{/if}
                        {/snippet}
                    </Bench>
                </div>
            {/if}
        {/if}
    </div>
</div>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    .guide {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;

        @include below($panel) {
            grid-template-columns: minmax(0, 1fr);
        }
    }

    .topic {
        grid-area: 1 / 1;
        width: 100%;
        min-width: 0;

        // Beside the list of topics, which is as wide as this.
        @include lesson-place(248px, 1160px);

        @include below($panel) {
            grid-area: auto;
            padding: 0 24px 40px;
        }

        @include narrow {
            padding-inline: 16px;
        }
    }

    h1 {
        margin: 0 0 8px;
        font-size: 2rem;

        // Leaves the room of the introduction that a trial goes without.
        &:has(+ [hidden]) {
            margin-bottom: 24px;
        }
    }

    h2 {
        margin: 0 0 12px;
        font-size: var(--size-title);
    }

    .purpose {
        max-width: 38rem;
        margin: 0 0 24px;
        color: var(--muted);
        font-size: var(--size-lead);
        line-height: var(--leading-short);

        // The switch leaves too little beside it for a line of text there.
        @include narrow {
            clear: both;
        }
    }

    // Stays in reach beside the title, however far somebody has read.
    .views {
        position: sticky;
        top: calc(var(--topbar) + 12px);
        z-index: 5;
        float: right;
        margin: 0 0 12px 16px;
        border-radius: var(--radius-lg);

        @include glass(var(--bg), 80%);

        :global(button) {
            flex: 1 0 auto;
            padding-inline: 14px;
        }
    }

    // Below the switch, or the switch would take from its width on a phone.
    .trial {
        clear: both;
    }

    section {
        margin-bottom: 32px;

        p {
            max-width: 44rem;
            margin: 0;
            font-size: var(--size-lead);
            line-height: var(--leading-short);
        }
    }

    dl {
        max-width: 62rem;
        margin: 0;
        line-height: var(--leading-note);

        div {
            display: grid;
            grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
            gap: 4px 32px;
            padding: 12px 0;
            border-top: 1px solid var(--line);

            @include narrow {
                grid-template-columns: minmax(0, 1fr);
            }
        }
    }

    dt {
        font-weight: 600;
    }

    dd {
        margin: 0;
        color: var(--muted);
    }

    .steps {
        display: grid;
        grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
        gap: 20px 56px;

        @include below($panel) {
            grid-template-columns: minmax(0, 1fr);
        }

        ol {
            margin: 0;
            padding-left: 1.3em;
            line-height: var(--leading-short);
        }

        li + li {
            margin-top: 0.4em;
        }

        p {
            font-size: inherit;
        }
    }

    .note {
        @include note;
    }

    .intro {
        @include chip;
        margin: -8px 0 24px;
    }
</style>
