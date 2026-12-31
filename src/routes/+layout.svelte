<script lang="ts">
    import { onMount, untrack } from "svelte";
    import { SITE_URL, STUDIO_URL } from "$app/env/public";
    import { onNavigate } from "$app/navigation";
    import { navigating, page } from "$app/state";
    import "../styles/app.scss";
    import Languages from "#lib/Languages.svelte";
    import LearnedCount from "#lib/LearnedCount.svelte";
    import LessonList from "#lib/LessonList.svelte";
    import Pane from "#lib/Pane.svelte";
    import PreferencesWindow from "#lib/PreferencesWindow.svelte";
    import ReportForm from "#lib/ReportForm.svelte";
    import SearchPalette from "#lib/SearchPalette.svelte";
    import SpotCube from "#lib/SpotCube.svelte";
    import Tooltip from "#lib/Tooltip.svelte";
    import TopBar from "#lib/TopBar.svelte";
    import type { NavNode } from "#lib/content/types.ts";
    import { said, showLocale, t } from "#lib/i18n.svelte.ts";
    import { keepFirstPage } from "#lib/keep-pages.ts";
    import { lastPlace } from "#lib/last-place.ts";
    import { LessonPane } from "#lib/lesson-pane.svelte.ts";
    import { leadsTo } from "#lib/links.ts";
    import { PREFERENCES } from "#lib/preferences.ts";
    import { Chosen } from "#lib/preferences.svelte.ts";
    import { href, linkTo, read, route } from "#lib/router.svelte.ts";
    import {
        accentOf,
        hasPage,
        lessonPaths,
        loadCubes,
        loadTrainerCases,
        nav,
        openIn,
        settings,
        shownAt,
        titleOf,
    } from "#lib/site.ts";
    import { countVisit, startVisits } from "#lib/visits.ts";
    import { provideWidgetSite } from "#lib/widgets/site.ts";
    import type { LayoutProps } from "./$types";

    let { data, children }: LayoutProps = $props();

    // One language for the whole module is safe on the server too, since a page is drawn there in one go.
    untrack(() => showLocale(data.locale));
    $effect.pre(() => showLocale(data.locale));

    provideWidgetSite({
        titleOf,
        casesOf: loadTrainerCases,
        cubesOf: loadCubes,
        hasMarkLinks: true,
        firstLesson: () => lessonPaths[0],
        lastPlace: () => {
            const place = lastPlace();

            return place && hasPage(place.path) ? place : undefined;
        },
    });

    const choices = new Chosen(PREFERENCES);
    const hasList = $derived(!page.data.lesson?.layout?.hides?.includes("lists"));
    const pane = new LessonPane(() => hasList);

    let isSearchOpen = $state(false);
    let preferences = $state<PreferencesWindow>();

    function isTyping(target: EventTarget | null): boolean {
        return target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
    }

    function onKeydown(event: KeyboardEvent): void {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
            event.preventDefault();
            isSearchOpen = true;
        } else if (event.key === "/" && !isTyping(event.target) && !isSearchOpen) {
            event.preventDefault();
            isSearchOpen = true;
        } else if (event.key === "Escape" && pane.isOpen && !isSearchOpen) {
            pane.close();
        }
    }

    onNavigate(({ to }) => {
        pane.isOpen = false;

        // Only the page a reader lands on is there before the scripts, so later ones may fade in.
        if (to && read(to.url).path !== route.path) {
            delete document.documentElement.dataset.first;
        }
    });

    onMount(keepFirstPage);

    // Only the real site counts its visits.
    onMount(() =>
        startVisits(location.origin === new URL(SITE_URL).origin ? new URL("/api/visits", STUDIO_URL).href : undefined),
    );

    // Only the page counts, so a change of the language is no new visit.
    $effect(() => {
        const { path } = route;

        untrack(() => countVisit(path, page.status === 404, data.locale));
    });
</script>

<svelte:window onkeydown={onKeydown} />

{#snippet count(node: NavNode)}<LearnedCount {node} />{/snippet}

<Tooltip />
<SpotCube />
<a class="skip" href="#main">{t("skipToContent")}</a>
<TopBar {pane} onSearch={() => (isSearchOpen = true)} onPreferences={() => preferences?.show()} />

<div class={["shell", { listed: hasList }]}>
    <Pane {pane} isOver={!hasList}>
        <div class="languages"><Languages onpick={openIn} /></div>
        <LessonList
            nodes={nav()}
            path={route.path}
            hrefOf={(path) => href(shownAt(path))}
            {accentOf}
            {count}
            onopen={() => (pane.isOpen = false)}
            more={settings.site.menu.map(({ label, href: link }) => ({
                path: link,
                title: said(label),
                link: linkTo(link),
                isHere: leadsTo(link, route.path),
            }))}
        />
    </Pane>

    <div class="room" aria-busy={navigating.to !== null}>{@render children()}</div>
</div>

<SearchPalette isOpen={isSearchOpen} onClose={() => (isSearchOpen = false)} />
<PreferencesWindow bind:this={preferences} {choices} />
<ReportForm />

<style lang="scss">
    @use "mixins" as *;

    .skip {
        @include skip-link;
    }

    .shell.listed {
        --list: #{$list};

        @include beside-list {
            display: grid;
            grid-template-columns: var(--list) minmax(0, 1fr);
            transition: grid-template-columns var(--slow) var(--ease);
        }
    }

    :global([data-list="away"]) .shell.listed {
        --list: 0px;
    }

    .room {
        min-width: 0;
        transition: opacity var(--slow);

        // Most pages are there at once, so only a slow one tells that it is on its way.
        &[aria-busy="true"] {
            opacity: 0.5;
            transition-delay: var(--slow);
        }
    }

    // Only where the bar on top has no room for it.
    .languages {
        display: none;

        @include below($phone) {
            display: block;
            flex: none;
            margin: 12px 16px 0;
        }
    }
</style>
