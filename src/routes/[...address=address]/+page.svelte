<script lang="ts">
    import PageFrame from "#lib/PageFrame.svelte";
    import PageHead from "#lib/PageHead.svelte";
    import PageView from "#lib/PageView.svelte";
    import { outlineOf } from "#lib/content/parts.ts";
    import { keepPlace } from "#lib/last-place.ts";
    import { inOwnColors } from "#lib/own-colors.svelte.ts";
    import { watchParts } from "#lib/reading.ts";
    import { lessonPaths } from "#lib/site.ts";
    import type { PageProps } from "./$types";

    let { data }: PageProps = $props();

    const lesson = $derived(data.lesson);

    /** Headings to jump to, of which a single one is no list. */
    const headings = $derived.by(() => {
        const all = lesson.layout?.hides?.includes("outline") ? [] : outlineOf(lesson);

        return all.length > 1 ? all.map((each) => ({ ...each, title: inOwnColors(each.title) })) : [];
    });

    /** Id of the part being read, which nobody has reached at the top of a page. */
    let part = $state("");

    let isWhole = $state(false);

    // Looks for the headings again once a long page has all of them.
    $effect(() => {
        void isWhole;

        return watchParts(
            headings.map(({ id }) => id),
            (id) => (part = id),
        );
    });

    $effect(() => {
        if (lessonPaths.includes(lesson.path)) {
            // The part of the page before is still known until the new one reports its own.
            keepPlace({ path: lesson.path, part: headings.some(({ id }) => id === part) ? part : "" });
        }
    });
</script>

<!-- The home page goes by the name of the site and is described by it. -->
<PageHead title={lesson.path && lesson.banner} {...data.head} />

<PageFrame width={lesson.layout?.width} {headings} {part}>
    {#key lesson.path}<PageView page={lesson} {headings} {part} bind:isWhole />{/key}
</PageFrame>
