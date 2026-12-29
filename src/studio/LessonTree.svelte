<script lang="ts">
    import type { Snippet } from "svelte";
    import Icon, { type IconName } from "../lib/Icon.svelte";
    import { i18n } from "../lib/i18n.svelte.ts";
    import { href } from "../lib/router.svelte.ts";
    import LessonList from "../lib/LessonList.svelte";
    import type { NavNode } from "../lib/content/types.ts";
    import type { Localized } from "../lib/types.ts";
    import { toneOf } from "./company.ts";
    import { glide, moved, sortable } from "./drag.ts";
    import { inMenuOrder, parentOf, type Colleague, type LessonLink, type SettingLink } from "./lessons.ts";
    import { OWN_PAGES, addressOf, type OwnPage } from "./addresses.ts";
    import { say } from "./messages.ts";
    import NewLesson from "./NewLesson.svelte";

    interface Props {
        /** What belongs to the whole site, which closes the list. */
        settings: SettingLink[];
        lessons: LessonLink[];
        path: string;
        /** The page of Studio itself that is open, such as the guide. */
        ownPage: OwnPage | undefined;
        /** The page that was asked for and is still on its way. */
        opening: string;
        others: Colleague[];
        /** Who else has Studio open, for a screen without room for it at the top. */
        crowd: Snippet;
        accentOf: (path: string) => string;
        canReorder: boolean;
        /** What went wrong, shown in the dialog because it covers the page. */
        problem: string;
        /** Clears what went wrong before, as the dialog opens. */
        onask: () => void;
        onreorder: (paths: string[]) => Promise<void>;
        oncreate: (title: Localized<string>, parent: string) => Promise<boolean>;
        /** Whether this person decides on who may come in. */
        onpeople?: () => void;
        /** How many reports of readers wait. */
        reports: number;
        /** How many tasks are left. */
        tasks: number;
        onsettings: () => void;
    }

    let {
        settings,
        lessons,
        path,
        ownPage,
        opening,
        others,
        crowd,
        accentOf,
        canReorder,
        problem,
        onask,
        onreorder,
        oncreate,
        onpeople,
        reports,
        tasks,
        onsettings,
    }: Props = $props();

    let dialog = $state<NewLesson>();

    /** The order somebody just chose, until the server has answered. */
    let chosen = $state.raw<string[]>();

    const shown = $derived(chosen?.flatMap((path) => lessons.filter((each) => each.path === path)) ?? lessons);

    const childrenOf = (root: string) => shown.filter((each) => parentOf(each.path) === root);

    const nodesIn = (root: string): NavNode[] =>
        childrenOf(root).map(({ path: each, title }) => ({
            path: each,
            title: title[i18n.locale],
            children: nodesIn(each),
        }));

    const nodes = $derived(nodesIn(""));

    const isDraft = ({ draft, published }: LessonLink | SettingLink): boolean => draft !== published;
    const linkOf = (path: string) => [...lessons, ...settings].find((each) => each.path === path);

    /** Counts what waits on a page and on those under it, whose own marks are out of sight. */
    const draftsAt = (root: string): number =>
        lessons.filter((each) => isDraft(each) && `${each.path}/`.startsWith(`${root}/`)).length;

    const siblings = $derived(childrenOf(parentOf(path)));
    const index = $derived(siblings.findIndex((each) => each.path === path));

    /** Moves a lesson among those beside it, together with the lessons it holds. */
    async function reorder(from: number, to: number, list: HTMLElement): Promise<void> {
        const beside = childrenOf(list.dataset.under ?? "");
        const others = shown.filter((each) => !beside.includes(each));
        const order = inMenuOrder([...others, ...moved(beside, from, to)]).map((each) => each.path);

        chosen = order;
        await onreorder(order);

        // A refused order glides back, unless a newer one is still on its way.
        if (chosen === order) {
            glide(list, () => (chosen = undefined));
        }
    }

    function shift(button: HTMLElement, direction: -1 | 1): void {
        const list = button.closest("ul");

        if (list) {
            glide(list, () => void reorder(index, index + direction, list));
        }
    }

    // One for every list and not one for each, or news about a lesson would end what is being dragged.
    const sorting = sortable({
        grip: ".row",
        isOn: () => canReorder,
        onmove: (...way) => void reorder(...way),
    });

    /** Asks for the name of a new lesson, which most often belongs beside the one that is open. */
    export function ask(): void {
        onask();
        dialog?.ask(parentOf(path));
    }
</script>

{#snippet marks(each: string, isFolded: boolean)}
    {const link = $derived(linkOf(each))}
    {const waiting = $derived(isFolded ? draftsAt(each) : 0)}
    {#if waiting > 1 || (waiting && link && !isDraft(link))}
        <small>{say("draftsInside", { count: waiting })}</small>
    {:else if link && isDraft(link)}
        <small>{say("draftShort")}</small>
    {/if}
    {#each others.filter((other) => other.path === each && !other.isMe) as { client, name } (client)}
        <i class="who" style:background={toneOf(client)} data-tip={name}><span class="unseen">{name}</span></i>
    {/each}
    {#if opening === each}<i class="turning" aria-hidden="true"></i>{/if}
{/snippet}

{#snippet order()}
    <button
        type="button"
        class="icon-button"
        disabled={index <= 0}
        aria-label={say("moveUp")}
        data-tip={say("moveUp")}
        onclick={({ currentTarget }) => shift(currentTarget, -1)}
    >
        <Icon name="up" size={16} />
    </button>
    <button
        type="button"
        class="icon-button"
        disabled={index >= siblings.length - 1}
        aria-label={say("moveDown")}
        data-tip={say("moveDown")}
        onclick={({ currentTarget }) => shift(currentTarget, 1)}
    >
        <Icon name="down" size={16} />
    </button>
{/snippet}

<div class="head">
    <h2>{say("lessons")}</h2>
    <div class="crowd">{@render crowd()}</div>
    <button type="button" class="icon-button" aria-label={say("newLesson")} data-tip={say("newLesson")} onclick={ask}>
        <Icon name="plus" />
    </button>
    {#if onpeople}
        <button
            type="button"
            class="icon-button"
            aria-haspopup="dialog"
            aria-label={say("people")}
            data-tip={say("people")}
            onclick={onpeople}
        >
            <Icon name="people" />
        </button>
    {/if}
</div>
<LessonList
    {nodes}
    {path}
    hrefOf={href}
    {accentOf}
    {marks}
    tools={canReorder ? order : undefined}
    sorting={canReorder ? sorting : undefined}
/>
<!-- What belongs to Studio and not to the site stays in sight below the list. -->
<div class="foot">
    {#each settings as { path: each } (each)}
        <a
            class={["item", { current: each === path }]}
            href={href(addressOf(each))}
            aria-current={each === path ? "page" : undefined}
        >
            <Icon name="link" size={18} />
            <span class="name"><span>{say(`page-${each}`)}</span>{@render marks(each, false)}</span>
        </a>
    {/each}
    {@render own("tasks", "check", tasks, say("tasksLeft"))}
    {@render own("reports", "mail", reports, say("reportsWaiting"))}
    {@render own("stats", "stats")}
    {@render own("guide", "help")}
    <button type="button" class="item" aria-haspopup="dialog" onclick={onsettings}>
        <Icon name="settings" size={18} />{say("preferences")}
    </button>
</div>

{#snippet own(page: OwnPage, icon: IconName, count = 0, unit = "")}
    <a
        class={["item", { current: ownPage === page }]}
        href={href(OWN_PAGES[page])}
        aria-current={ownPage === page ? "page" : undefined}
    >
        <Icon name={icon} size={18} />{say(page)}
        {#if count}<span class="count">{count}<span class="unseen">{unit}</span></span>{/if}
    </a>
{/snippet}

<!-- A press beside it must not lose a name that is half written. -->
<NewLesson bind:this={dialog} {lessons} {problem} {oncreate} />

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    .foot {
        padding: 6px 10px max(8px, env(safe-area-inset-bottom));
        border-top: 1px solid var(--line);
    }

    .item {
        @include menu-item;

        position: relative;
        text-decoration: none;

        > :global(svg) {
            flex: none;
        }

        .count {
            margin-left: auto;
            color: var(--muted);
            font-variant-numeric: tabular-nums;
        }

        &.current {
            @include current;
        }
    }

    // A mark that comes and goes would start a second line and move the rest, so the name gives way instead.
    .name {
        display: flex;
        gap: 4px;
        align-items: center;
        min-width: 0;
        white-space: nowrap;

        > span {
            overflow: hidden;
            text-overflow: ellipsis;
        }

        .turning {
            right: 8px;
            margin: 0;
        }

        small ~ .turning {
            display: none;
        }
    }

    .head {
        --button: 36px;

        display: flex;
        gap: 2px;
        align-items: center;
        min-height: 52px;
        padding: 0 10px 0 24px;

        h2 {
            flex: 1;
            margin: 0;
            font-size: var(--size-control);
            font-weight: 600;
        }
    }

    .crowd {
        display: none;

        @include below($bar) {
            display: block;
        }
    }

    .who {
        display: inline-block;
        width: 8px;
        height: 8px;
        margin-left: 4px;
        border-radius: 50%;
    }

    .unseen {
        @include unseen;
    }

    // Waits a moment, since most lessons are there sooner.
    .turning {
        @include waiting;

        // Takes no room, or a name could wrap and move everything below it.
        position: absolute;
        margin: 2px 0 0 6px;
        animation:
            turn 0.8s linear infinite,
            fade var(--quick) var(--quick) backwards;
    }

    small {
        margin-left: 4px;
        color: var(--muted);
        font-size: var(--size-tiny);
        font-weight: 400;
    }
</style>
