<!-- A list of what waits and of what is done, such as the reports of readers. -->
<script lang="ts" generics="Item extends Waiting">
    import { tick, untrack, type Snippet } from "svelte";
    import Icon from "../lib/Icon.svelte";
    import StudioPage from "./StudioPage.svelte";
    import Tabs from "./Tabs.svelte";
    import Skeleton from "../lib/Skeleton.svelte";
    import { dayIn } from "../lib/content/values.ts";
    import { i18n } from "../lib/i18n.svelte.ts";
    import { href } from "../lib/router.svelte.ts";
    import type { LessonLink, Waiting } from "./lessons.ts";
    import { addressOf } from "./addresses.ts";
    import { say } from "./messages.ts";

    interface Props {
        name: string;
        note?: string;
        isOpen: boolean;
        /** All of them, or nothing while they are on their way. */
        items: Item[] | undefined;
        words: { open: string; done: string; none: string; noneDone: string; settle: string };
        lessons: LessonLink[];
        /** Whether this person may delete one for good. */
        canRemove: (item: Item) => boolean;
        /** How many the server last said are open, which changes as others work on them. */
        waiting: number;
        onload: () => Promise<unknown>;
        onsettle: (item: Item, isDone: boolean) => Promise<unknown>;
        /** Asks first, since it cannot be undone. */
        onremove: (item: Item) => Promise<unknown>;
        /** Stands above the list, such as a form for a new one. */
        top?: Snippet;
        /** What is told beside the day. */
        about?: Snippet<[item: Item, hasLesson: boolean]>;
    }

    let {
        name,
        note,
        isOpen,
        items,
        words,
        lessons,
        canRemove,
        waiting,
        onload,
        onsettle,
        onremove,
        top,
        about,
    }: Props = $props();

    let page = $state<StudioPage>();
    let root = $state<HTMLElement>();
    let isDone = $state(false);
    /** The one whose change is on its way. */
    let busy = $state<number>();
    /** Set when nothing came, so that it can be asked for again. */
    let hasFailed = $state(false);

    const listed = $derived(items?.filter((item) => item.isDone === isDone));
    const open = $derived(items?.filter((item) => !item.isDone).length ?? 0);

    async function load(): Promise<void> {
        hasFailed = false;
        await onload();
        hasFailed = !items;
    }

    // Somebody else added or settled one while the list is in sight.
    $effect(() => {
        const isStale = isOpen && items && waiting !== open;

        if (isStale && busy === undefined) {
            untrack(() => void load());
        }
    });

    function titleOf(path: string): string | undefined {
        const title = lessons.find((lesson) => lesson.path === path)?.title;

        return title && (title[i18n.locale] || title.vi);
    }

    const dayOf = (time: number): string => dayIn(i18n.locale, new Date(time).toLocaleDateString("sv"));

    async function change(item: Item, work: () => Promise<unknown>): Promise<void> {
        if (busy !== undefined) {
            return;
        }

        busy = item.id;
        await work();
        busy = undefined;
        await tick();

        // The button goes away with its entry, and would take the keyboard along.
        if (isOpen && !root?.contains(document.activeElement)) {
            page?.focus();
        }
    }
</script>

<StudioPage bind:this={page} title={name} {note} {isOpen} onopen={load}>
    {@render top?.()}
    <div class={{ which: top }}>
        <Tabs
            options={[
                { value: 0, label: open ? `${words.open} (${open})` : words.open },
                { value: 1, label: words.done },
            ]}
            value={Number(isDone)}
            label={name}
            onpick={(value) => (isDone = Boolean(value))}
        />
    </div>
    <div bind:this={root}>
        {#if listed?.length}
            <ul>
                {#each listed as item (item.id)}
                    {const title = $derived(titleOf(item.path))}
                    <li>
                        {#if title}
                            <a class="page" href={href(addressOf(item.path))}>
                                {title}
                            </a>
                        {:else if item.path}
                            <span class="page">{say("reportGone", { path: item.path })}</span>
                        {/if}
                        <p class="text" lang={item.locale}>{item.text}</p>
                        <p class="about">{dayOf(item.created)}{@render about?.(item, Boolean(title))}</p>
                        <div class="acts">
                            <button
                                type="button"
                                class="chip"
                                disabled={busy === item.id}
                                onclick={() => change(item, () => onsettle(item, !isDone))}
                            >
                                <Icon name={isDone ? "undo" : "check"} size={18} />
                                {isDone ? say("reportReopen") : words.settle}
                            </button>
                            {#if canRemove(item)}
                                <button
                                    type="button"
                                    class="chip risky"
                                    disabled={busy === item.id}
                                    onclick={() => change(item, () => onremove(item))}
                                >
                                    <Icon name="trash" size={18} />{say("deleteReport")}
                                </button>
                            {/if}
                        </div>
                    </li>
                {/each}
            </ul>
        {:else if listed}
            <p class="note empty">{isDone ? words.noneDone : words.none}</p>
        {:else if hasFailed}
            <button type="button" class="button ghost retry" onclick={load}>{say("tryAgain")}</button>
        {:else}
            <Skeleton kind="form" label={name} />
        {/if}
    </div>
</StudioPage>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    .which {
        margin-top: 32px;
    }

    .retry {
        margin-top: 24px;
    }

    ul {
        margin: 0;
        padding: 0;
        list-style: none;
    }

    li {
        display: grid;
        gap: 6px;
        padding: 16px 0;

        &:not(:last-child) {
            border-bottom: 1px solid var(--line);
        }

        p {
            margin: 0;
        }
    }

    .page {
        justify-self: start;
        font-weight: 600;
        overflow-wrap: anywhere;

        @include touch {
            min-width: $finger;

            // Grows the target and not the gaps around the name.
            margin: -9px 0;
            padding: 9px 0;
        }
    }

    a {
        @include text-link;
    }

    .text {
        line-height: var(--leading-note);
        overflow-wrap: anywhere;
        white-space: pre-line;
    }

    .about {
        color: var(--muted);
        font-size: var(--size-small);
    }

    .acts {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-top: 4px;
    }

    .chip {
        @include chip;
    }

    .risky {
        color: var(--bad);
    }

    .empty {
        margin: 24px 0 0;
    }
</style>
