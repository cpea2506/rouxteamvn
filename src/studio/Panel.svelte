<script lang="ts">
    import { NodeSelection } from "prosemirror-state";
    import Icon from "../lib/Icon.svelte";
    import { plain } from "../lib/content/runs.ts";
    import { IMAGE_SIZES, MAX_DESCRIPTION } from "../lib/content/types.ts";
    import { i18n } from "../lib/i18n.svelte.ts";
    import { hasVietnamese } from "../lib/text.ts";
    import { LOCALES } from "../lib/types.ts";
    import ButtonPanel from "./ButtonPanel.svelte";
    import ColorPick from "../lib/ColorPick.svelte";
    import ColumnsPanel from "./ColumnsPanel.svelte";
    import CubePanel from "./CubePanel.svelte";
    import EmbedField from "./EmbedField.svelte";
    import GrowingField from "./GrowingField.svelte";
    import LayoutFields from "./LayoutFields.svelte";
    import Levels from "./Levels.svelte";
    import Segments from "../lib/Segments.svelte";
    import Tabs from "./Tabs.svelte";
    import SettingFields from "./SettingFields.svelte";
    import { findCube, setAttrs } from "./blocks.ts";
    import { rowOf } from "./buttons.ts";
    import { columnsOf } from "./columns.ts";
    import { cubeOf, cubesIn, widgetOf, type Other } from "./document.ts";
    import { MAX_TITLE, twinOf } from "./draft.ts";
    import type { LessonEditor } from "./editor.svelte.ts";
    import type { Topic } from "./guide.ts";
    import type { LessonLink } from "./lessons.ts";
    import { say } from "./messages.ts";
    import { PAGE_TABS, panel } from "./panel.svelte.ts";
    import { nodes } from "./schema.ts";
    import { CREDITS, WIDGETS, tidiedAll } from "./settings.ts";

    interface Props {
        editor: LessonEditor;
        lessons: LessonLink[];
        isFixed: boolean;
        canRemove: boolean;
        /** Whether the settings of the whole page belong here as well. */
        hasPage?: boolean;
        /** Where the site puts the page under the name it has now. */
        address?: string;
        onreplace?: (at: number) => void;
        onremove?: () => void;
        /** Shows another video or website in a block, and returns what is wrong if that fails. */
        onembed: (address: string, at: number) => Promise<string>;
    }

    let {
        editor,
        lessons,
        address = "",
        isFixed,
        canRemove,
        hasPage = true,
        onreplace,
        onremove,
        onembed,
    }: Props = $props();

    const current = $derived(editor.current);
    const type = $derived(current?.node.type);
    const cube = $derived(current && type === nodes.cube ? cubeOf(current.node) : undefined);
    /** Stays when the cube is gone, since a field still asks for it in the moment it is taken away. */
    let last: typeof cube;
    const kept = $derived.by(() => (last = cube ?? last));
    const twin = $derived(cube && twinOf(cube, cubesIn(editor.state.doc)));

    const widget = $derived(current && type === nodes.widget ? widgetOf(current.node) : undefined);
    /** Whether somebody chose a place, since a lesson opens with a cursor nobody sees. */
    const isSeen = $derived(editor.hasCursor || editor.state.selection instanceof NodeSelection);
    const columns = $derived(isSeen ? columnsOf(editor.state) : undefined);

    /** The text being written as it reads in the other languages, where moves and names need none. */
    const versions = $derived.by(() => {
        const { parent } = editor.state.selection.$from;

        if (!isSeen || !("other" in parent.attrs) || !parent.textContent.trim()) {
            return [];
        }

        const other = parent.attrs.other as Other | null;

        return LOCALES.filter((locale) => locale !== i18n.locale)
            .map((locale) => ({ locale, text: plain(other?.[locale] ?? []) }))
            .filter(({ text }) => text || hasVietnamese(parent.textContent));
    });

    /** What is selected with all it stands in, of which the panel shows one at a time. */
    const levels = $derived.by(() => {
        const block = cube ? "cube" : widget ? (`widget-${widget.kind}` as const) : undefined;
        const own = block ?? (type === nodes.image ? "picture" : type === nodes.embed ? "embedShort" : undefined);

        const topic: Topic | undefined =
            widget?.kind === "divider"
                ? undefined
                : (widget?.kind ?? (cube ? "cube" : type === nodes.image ? "picture" : "embed"));

        return [
            ...(hasPage ? [{ id: "page", name: say("level-page"), topic: "page" } as const] : []),
            ...(columns
                ? [
                      columns.node.attrs.order === "steps"
                          ? ({ id: "columns", name: say("stepList"), topic: "steps" } as const)
                          : ({ id: "columns", name: say("columns"), topic: "columns" } as const),
                  ]
                : []),
            ...(own ? [{ id: "block", name: say(own), topic } as const] : []),
        ];
    });

    type Level = (typeof levels)[number]["id"];

    /** Changes as the writer goes on in the text, which the panel then follows again. */
    const at = $derived([editor.path, editor.visits, cube?.id ?? type?.name].join(" "));
    let chosen = $state.raw<{ at: string; level: Level }>();

    const level = $derived.by((): Level | undefined => {
        if (chosen?.at === at && levels.some(({ id }) => id === chosen?.level)) {
            return chosen.level;
        }

        return levels.at(isSeen ? -1 : 0)?.id;
    });

    function changeCube(id: string, changes: Record<string, unknown>): void {
        const found = findCube(editor.state.doc, id);

        if (found) {
            editor.run(setAttrs(found.pos, changes), false);
        }
    }

    const isSection = $derived(!editor.path.includes("/"));
</script>

{#if level}
    <Levels {levels} {level} onpick={(next) => (chosen = { at, level: next })} />
{/if}

{#if cube && kept}
    <!-- Stays on the page, so a line that is still wrong is kept while the columns around it are open. -->
    <div hidden={level !== "block"}>
        {#key cube.id}<CubePanel cube={kept} {twin} onchange={(changes) => changeCube(kept.id, changes)} />{/key}
    </div>
{/if}

{#if level === "page"}
    {@render pagePart()}
{:else if level === "columns" && columns}
    <!-- Each one has its own open column and its own preview. -->
    {#key columns.pos}<ColumnsPanel {editor} {columns} />{/key}
{:else if current && widget}
    <section>
        {#if !Object.keys(WIDGETS[widget.kind]).length}
            <p class="note">{say("noFields")}</p>
        {/if}
        {const row = $derived(rowOf(current.node))}
        {#if row?.items.length}
            {#key current.pos}<ButtonPanel {editor} at={current.pos} {row} {lessons} />{/key}
        {:else}{#key current.pos}
                <SettingFields
                    fields={WIDGETS[widget.kind]}
                    content={current.node.attrs.data}
                    {lessons}
                    place="widget."
                    onchange={(data) => editor.run(setAttrs(current.pos, { data }), false)}
                />
            {/key}{/if}
    </section>
{:else if current && type === nodes.image}
    <section>
        <div class="size">
            <span id="picture-size">{say("size")}</span>
            <Segments
                labelledby="picture-size"
                options={[...IMAGE_SIZES, null].map((value) => ({ value, label: say(value ?? "full") }))}
                value={current.node.attrs.size as (typeof IMAGE_SIZES)[number] | null}
                onpick={(size) => editor.run(setAttrs(current.pos, { size }), false)}
            />
        </div>
        <label>
            <span>{say("alt")}</span>
            <GrowingField
                maxlength={200}
                bind:value={
                    () => current.node.attrs.alt[i18n.locale],
                    (alt) =>
                        editor.run(
                            setAttrs(current.pos, { alt: { ...current.node.attrs.alt, [i18n.locale]: alt } }),
                            false,
                        )
                }
            />
        </label>
        {#if onreplace}
            <button type="button" class="chip" onclick={() => onreplace(current.pos)}>
                {say("replace")}
            </button>
        {/if}
    </section>
{:else if current && type === nodes.embed}
    <section>
        {#key current.pos}
            <EmbedField src={current.node.attrs.src} onchange={(link) => onembed(link, current.pos)} />
        {/key}
    </section>
{/if}

{#each versions as { locale, text } (locale)}
    <section class="version">
        <p class="note">{say("otherVersion")} <span class="locale">{locale}</span></p>
        <p class={{ note: !text }} lang={text ? locale : undefined}>{text || say("noVersion")}</p>
    </section>
{/each}

{#snippet pagePart()}
    <Tabs
        label={say("lesson")}
        options={PAGE_TABS.map((value) => ({ value, label: say(value) }))}
        value={panel.page}
        onpick={(tab) => (panel.page = tab)}
    />
    <div class="tab">
        {#if panel.page === "general"}
            <section>
                <label>
                    <span>{say("menuName")}</span>
                    <GrowingField
                        maxlength={MAX_TITLE}
                        bind:value={
                            () => editor.title[i18n.locale], (text) => editor.setName("title", i18n.locale, text)
                        }
                        aria-describedby={address ? "menu-address" : undefined}
                    />
                </label>
                {#if address}<p class="note address" id="menu-address">/{address}/</p>{/if}
                {#if !isFixed}
                    <label>
                        <span>{say("shareText")}</span>
                        <GrowingField
                            maxlength={MAX_DESCRIPTION}
                            aria-describedby="share-text"
                            bind:value={() => editor.description, (text) => editor.setDescription(text)}
                        />
                    </label>
                    <p class="note" id="share-text">{say("shareTextHelp")}</p>
                {/if}
                {#if isSection}
                    <div class="head">
                        <p class="note">{say("sectionColor")}</p>
                        <ColorPick
                            label={say("sectionColor")}
                            value={editor.color}
                            onpick={(color) => editor.setColor(color)}
                        />
                    </div>
                {/if}
                {#if canRemove}
                    <!-- The reason is on the wrapper, since a button that is off shows none. -->
                    <span class="remove" data-tip={isFixed ? say("isFixed") : undefined}>
                        <button type="button" class="chip" disabled={isFixed} onclick={onremove}>
                            <Icon name={isFixed ? "lock" : "trash"} size={16} />{say("removeLesson")}
                        </button>
                    </span>
                {/if}
            </section>
        {:else if panel.page === "display"}
            <LayoutFields layout={editor.layout} onchange={(layout) => editor.setLayout(layout)} />
        {:else}
            {#key editor.path}
                <SettingFields
                    fields={CREDITS}
                    content={{ ...(editor.credits ?? tidiedAll(CREDITS, {})) }}
                    place="credits."
                    onchange={(credits) => editor.setCredits(credits)}
                />
            {/key}
        {/if}
    </div>
{/snippet}

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    @include section;

    .tab {
        margin-top: 20px;
    }

    section > .chip {
        justify-self: start;
    }

    .remove {
        justify-self: start;
    }

    // Stays in sight below a long form, since it is read while the text is written.
    .version {
        position: sticky;
        bottom: -24px;
        gap: 6px;
        max-height: 40%;
        margin-top: 24px;
        padding-block: 16px 24px;
        overflow: auto;
        overscroll-behavior: contain;
        border-top: 1px solid var(--line);
        background: var(--surface);
        line-height: var(--leading-note);

        p {
            margin: 0;
            overflow-wrap: anywhere;
            white-space: pre-line;
        }
    }

    .locale {
        font: var(--size-tiny) var(--font-mono);
        text-transform: uppercase;
    }

    label,
    .size {
        @include labelled;
    }
</style>
