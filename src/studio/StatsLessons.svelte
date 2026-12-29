<script lang="ts">
    import Icon from "../lib/Icon.svelte";
    import { i18n } from "../lib/i18n.svelte.ts";
    import { href } from "../lib/router.svelte.ts";
    import type { LessonLink, LessonStats } from "./lessons.ts";
    import { say, type StudioKey } from "./messages.ts";

    interface Props {
        stats: LessonStats[];
        lessons: LessonLink[];
        nameOf: (path: string) => string;
        /** Runs as a lesson opens. */
        onopen: () => void;
    }

    let { stats, lessons, nameOf, onopen }: Props = $props();

    type Row = LessonStats & { name: string; isDraft: boolean };
    type Column = "name" | "cubes" | "untranslated" | "reports" | "updated";

    /** What a page can lack, in the order in which it matters to readers. */
    const LACKS = {
        report: ({ reports }: Row) => reports > 0,
        draft: ({ isDraft }: Row) => isDraft,
        translation: ({ untranslated }: Row) => untranslated > 0,
        content: ({ isEmpty }: Row) => isEmpty,
        description: ({ isDescribed }: Row) => !isDescribed,
    };

    type Lack = keyof typeof LACKS;

    const COLUMNS: { name: Column; label: StudioKey; isCount?: boolean; isWide?: boolean }[] = [
        { name: "name", label: "statsPage" },
        { name: "cubes", label: "statsCubes", isCount: true, isWide: true },
        { name: "untranslated", label: "statsUntranslated", isCount: true },
        { name: "reports", label: "reports", isCount: true, isWide: true },
        { name: "updated", label: "statsUpdated" },
    ];

    let lack = $state<Lack>();
    /** The oldest pages come first, since they need a look the most. */
    let column = $state<Column>("updated");
    let isDown = $state(false);

    const rows = $derived(
        stats.map((each): Row => {
            const link = lessons.find(({ path }) => path === each.path);

            return { ...each, name: nameOf(each.path), isDraft: Boolean(link && link.draft !== link.published) };
        }),
    );

    /** Shorter than elsewhere, since a phone has little room beside the names. */
    const dates = $derived(new Intl.DateTimeFormat(i18n.locale, { dateStyle: "medium", timeZone: "UTC" }));

    const lacks = $derived(
        (Object.keys(LACKS) as Lack[]).map((name) => ({ name, count: rows.filter(LACKS[name]).length })),
    );

    const shown = $derived(
        rows.filter((row) => !lack || LACKS[lack](row)).sort((one, other) => compared(one, other) * (isDown ? -1 : 1)),
    );

    function compared(one: Row, other: Row): number {
        const [a, b] = [one[column], other[column]];

        return typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b), i18n.locale);
    }

    /** Sorts by a column, with the most first for a number, or turns the order around. */
    function sort({ name, isCount = false }: (typeof COLUMNS)[number]): void {
        isDown = name === column ? !isDown : isCount;
        column = name;
    }
</script>

<div class="lacks">
    {#each lacks as { name, count } (name)}
        <button
            type="button"
            class={["chip", { active: name === lack }]}
            aria-pressed={name === lack}
            disabled={!count && name !== lack}
            onclick={() => (lack = name === lack ? undefined : name)}
        >
            {say(`lack-${name}`)} <span class="many">{count}</span>
        </button>
    {/each}
</div>

<table>
    <thead>
        <tr>
            {#each COLUMNS as each (each.name)}
                <th
                    scope="col"
                    class={{ count: each.isCount, wide: each.isWide }}
                    aria-sort={each.name === column ? (isDown ? "descending" : "ascending") : undefined}
                >
                    <button type="button" class="sort" onclick={() => sort(each)}>
                        {say(each.label)}
                        <span class={["arrow", { away: each.name !== column }]}>
                            <Icon name={isDown ? "down" : "up"} size={12} />
                        </span>
                    </button>
                </th>
            {/each}
        </tr>
    </thead>
    <tbody>
        {#each shown as row (row.path)}
            <tr>
                <th scope="row"><a href={href(row.path)} onclick={onopen}>{row.name}</a></th>
                <td class="count wide">{row.cubes}</td>
                <td class="count">{row.untranslated}</td>
                <td class="count wide">{row.reports}</td>
                <td class="day">{dates.format(new Date(row.updated))}</td>
            </tr>
        {/each}
    </tbody>
</table>

<style lang="scss">
    @use "mixins" as *;
    @use "stats" as *;

    @include stats-table;

    .lacks {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-bottom: 16px;
    }

    .chip {
        @include chip;

        &.active {
            @include chosen;
        }
    }

    .many {
        font-weight: 600;
        font-variant-numeric: tabular-nums;
    }

    .day {
        white-space: nowrap;
    }

    .sort {
        display: inline-flex;
        gap: 4px;
        align-items: center;
        min-height: 24px;
        vertical-align: middle;
        padding: 0;
        border: 0;
        background: none;
        color: inherit;
        font: inherit;
        text-align: inherit;
        cursor: pointer;

        // The word ends where its numbers do.
        .count & {
            flex-direction: row-reverse;
        }

        @include finger;

        @include hover-capable {
            &:hover {
                color: var(--ink);
            }
        }
    }

    [aria-sort] .sort {
        color: var(--ink);
        font-weight: 600;
    }

    // Keeps its room, so no column moves when another one is chosen.
    .arrow {
        display: inline-flex;

        &.away {
            visibility: hidden;
        }
    }
</style>
