<script lang="ts">
    import type { Command } from "prosemirror-state";
    import Icon, { type IconName } from "../lib/Icon.svelte";
    import { SITE_VALUES } from "../lib/content/types.ts";
    import { WIDGET_KINDS, type WidgetKind } from "../lib/content/widgets.ts";
    import { insertAfter } from "./blocks.ts";
    import { newColumns } from "./columns.ts";
    import { insertValue } from "./commands.ts";
    import type { LessonEditor } from "./editor.svelte.ts";
    import { PART_ICONS } from "./icons.ts";
    import { say } from "./messages.ts";
    import { nodes } from "./schema.ts";
    import { WIDGETS, tidiedAll } from "./shared/forms.ts";

    interface Props {
        editor: LessonEditor;
        /** The block that the new one goes below, or none to follow the cursor. */
        at?: number;
        close: () => void;
    }

    let { editor, at, close }: Props = $props();

    function insert(make: (at?: number) => Command): void {
        editor.insert(make, at);
        close();
    }

    function add(kind: WidgetKind): void {
        if (kind === "buttons") {
            close();
            editor.addButton(at);
        } else {
            insert((to) => insertAfter(nodes.widget.create({ kind, data: tidiedAll(WIDGETS[kind], {}) }), to));
        }
    }
</script>

{#snippet item(icon: IconName, label: string, onclick: () => void, about = "")}
    <button type="button" class="item" {onclick}>
        <Icon name={icon} size={18} />
        <span>
            {label}{#if about}<small>{about}</small>{/if}
        </span>
    </button>
{/snippet}

{@render item("columns", say("columns"), () => insert((to) => insertAfter(newColumns(2), to)), say("about-columns"))}
{@render item(
    "steps",
    say("stepList"),
    () => insert((to) => insertAfter(newColumns(3, "steps"), to)),
    say("about-steps"),
)}
{#each WIDGET_KINDS as kind}
    {@render item(
        PART_ICONS[kind],
        say(`widget-${kind}`),
        () => add(kind),
        kind === "divider" ? "" : say(`about-${kind}`),
    )}
{/each}
<div class="values" role="group" aria-labelledby="site-values">
    <p id="site-values">{say("siteValues")}</p>
    {#each SITE_VALUES as name}
        {@render item(name === "updated" ? "calendar" : "stats", say(`value-${name}`), () =>
            insert((to) => insertValue(name, to)),
        )}
    {/each}
</div>

<style lang="scss">
    .values {
        margin-top: 6px;
        padding-top: 6px;
        border-top: 1px solid var(--line);
    }

    // Keeps its size beside a long text.
    .item > :global(svg) {
        flex: none;
    }

    small {
        display: block;
        color: var(--muted);
        font-size: var(--size-small);
    }

    p {
        margin: 0;
        padding: 6px 12px 2px;
        color: var(--muted);
        font-size: var(--size-small);
    }
</style>
