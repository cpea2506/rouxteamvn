<script lang="ts">
    import type { Node } from "prosemirror-model";
    import type { Snippet } from "svelte";
    import Icon, { type IconName } from "../lib/Icon.svelte";
    import InsertParts from "./InsertParts.svelte";
    import { insertAfter } from "./blocks.ts";
    import { BOXES } from "./commands.ts";
    import type { LessonEditor } from "./editor.svelte.ts";
    import { say, type StudioKey } from "./messages.ts";
    import { nodes } from "./schema.ts";

    interface Props {
        editor: LessonEditor;
        /** The block that the new one goes below, which closing the menu forgets. */
        at: number | undefined;
        oncube: (at?: number) => void;
        onpicture: (at?: number) => void;
        embedMenu: Snippet<[close: () => void, at?: number]>;
        close: () => void;
    }

    let { editor, at, oncube, onpicture, embedMenu, close }: Props = $props();

    const listOf = (type: "bullet_list" | "ordered_list") =>
        nodes[type].create(null, nodes.list_item.create(null, nodes.paragraph.create()));

    const LINES: { icon: IconName; key: StudioKey; make: () => Node }[] = [
        { icon: "text", key: "newText", make: () => nodes.paragraph.create() },
        { icon: "heading", key: "newHeading", make: () => nodes.heading.create({ level: 2 }) },
        { icon: "bullets", key: "newBullets", make: () => listOf("bullet_list") },
        { icon: "numbers", key: "newNumbers", make: () => listOf("ordered_list") },
        ...BOXES.map((look) => ({
            icon: look,
            key: `style-${look}` as const,
            make: () => nodes.paragraph.create({ look }),
        })),
    ];

    /** What the menu goes on with, in place of its first list. */
    let next = $state<"embed" | "parts">();
</script>

{#snippet item(icon: IconName, key: StudioKey, onclick: () => void)}
    <button type="button" class="item" {onclick}><Icon name={icon} size={18} />{say(key)}</button>
{/snippet}

{#if next === "embed"}
    {@render embedMenu(close, at)}
{:else if next === "parts"}
    <InsertParts {editor} {at} {close} />
{:else}
    {#each LINES as { icon, key, make }}
        {@render item(icon, key, () => {
            editor.insert((to) => insertAfter(make(), to), at);
            close();
        })}
    {/each}
    {@render item("cube", "cube", () => {
        oncube(at);
        close();
    })}
    {@render item("picture", "picture", () => {
        onpicture(at);
        close();
    })}
    {@render item("embed", "embed", () => (next = "embed"))}
    {@render item("part", "parts", () => (next = "parts"))}
{/if}
