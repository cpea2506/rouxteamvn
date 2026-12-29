<script lang="ts">
    import { onMount, tick, untrack } from "svelte";
    import LoadFailed from "./lib/LoadFailed.svelte";
    import Footer from "./lib/Footer.svelte";
    import Icon from "./lib/Icon.svelte";
    import LessonList from "./lib/LessonList.svelte";
    import LearnedCount from "./lib/LearnedCount.svelte";
    import Pane from "./lib/Pane.svelte";
    import { LessonPane } from "./lib/lesson-pane.svelte.ts";
    import { keepPlace, lastPlace } from "./lib/last-place.ts";
    import { leadsTo } from "./lib/links.ts";
    import { tabTitle } from "./lib/identity.ts";
    import { i18n, said, t } from "./lib/i18n.svelte.ts";
    import PageView from "./lib/PageView.svelte";
    import PreferencesWindow from "./lib/PreferencesWindow.svelte";
    import ReportForm from "./lib/ReportForm.svelte";
    import SearchPalette from "./lib/SearchPalette.svelte";
    import Skeleton from "./lib/Skeleton.svelte";
    import Toc from "./lib/Toc.svelte";
    import Tooltip from "./lib/Tooltip.svelte";
    import TopBar from "./lib/TopBar.svelte";
    import { countVisit, startVisits } from "./lib/visits.ts";
    import { watchParts } from "./lib/reading.ts";
    import { PREFERENCES } from "./lib/preferences.ts";
    import { Chosen } from "./lib/preferences.svelte.ts";
    import { href, keepAddress, linkTo, replace, route, startRouter, typedOf } from "./lib/router.svelte.ts";
    import { scrollBack, scrollToAnchor } from "./lib/scroll.ts";
    import type { PageBundle } from "./lib/content/translations.ts";
    import {
        accentOf,
        favouritesPath,
        hasPage,
        lessonPaths,
        loadBundle,
        loadCubes,
        loadTrainerCases,
        nav,
        outlineOf,
        pageOf,
        settings,
        shownAt,
        titleOf,
    } from "./lib/site.ts";
    import { provideWidgetSite } from "./lib/widgets/site.ts";
    import type { NavNode, PagePart } from "./lib/content/types.ts";

    interface Props {
        /** The page the reader lands on, loaded before the site starts so nothing is blank. */
        initial?: PageBundle;
    }

    let { initial }: Props = $props();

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

    let isSearchOpen = $state(false);

    let bundle = $state.raw(untrack(() => initial));
    let failedPath = $state("");
    let main = $state<HTMLElement>();
    let preferences = $state<PreferencesWindow>();

    // A link in a lesson can lead to a page without content.
    $effect.pre(() => replace(shownAt(route.path)));

    // Reads only the path, because a page the route has left must not show under the new address.
    $effect(() => {
        const { path } = route;

        failedPath = "";

        void loadBundle(path).then(
            (loaded) => {
                if (path === route.path) {
                    bundle = loaded;
                }
            },
            () => {
                if (path === route.path) {
                    failedPath = path;
                }
            },
        );
    });

    const page = $derived(bundle?.page.path === route.path ? pageOf(bundle) : undefined);
    const isLoading = $derived(hasPage(route.path) && !page);
    const shownPath = $derived(isLoading ? undefined : route.path);
    /** Page whose shape the window has, which stays until the next page is there. */
    const shape = $derived(page ?? (isLoading && bundle ? pageOf(bundle) : undefined));
    const layout = $derived(shape?.layout);
    const shows = (part: PagePart): boolean => !layout?.hides?.includes(part);
    /** Headings to jump to, of which a single one is no list. */
    const headings = $derived.by(() => {
        const all = shape && shows("outline") ? outlineOf(shape) : [];

        return all.length > 1 ? all : [];
    });
    /** Id of the part being read, which nobody has reached at the top of a page. */
    let part = $state("");

    const pane = new LessonPane(() => shows("lists"));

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

    /** Skips to the content without the link itself, whose address would be read as a page. */
    function skip(event: MouseEvent): void {
        event.preventDefault();
        main?.focus();
    }

    $effect(() => {
        document.title = tabTitle(route.path && (page?.banner ?? (hasPage(route.path) ? "" : t("notFoundTitle"))));
    });

    let isWhole = $state(false);
    let isFirst = true;

    // Looks for the headings again once a long page has all of them.
    $effect(() => {
        void isWhole;

        if (!page) {
            return;
        }

        return watchParts(
            headings.map(({ id }) => id),
            (id) => (part = id),
        );
    });

    $effect(() => {
        if (page && lessonPaths.includes(page.path)) {
            // The part of the page before is still known until the new one reports its own.
            keepPlace({ path: page.path, part: headings.some(({ id }) => id === part) ? part : "" });
        }
    });

    // Reads the anchor and the path of the shown page, never the page itself, or switching language
    // would scroll the reader back to the top.
    $effect(() => {
        const { anchor } = route;
        const isShown = shownPath !== undefined;

        pane.isOpen = false;

        if (!isShown) {
            return;
        }

        void tick().then(() => {
            if (scrollBack()) {
                return;
            }

            // The page a reader lands on was readable before, so it stays where they scrolled to.
            const isLanding = isFirst;

            isFirst = false;

            if (scrollToAnchor(anchor) || isLanding) {
                return;
            }

            scrollTo(0, 0);
            // Screen readers announce the new page by its title.
            document.getElementById("page-title")?.focus({ preventScroll: true });
        });
    });

    $effect(() => {
        document.documentElement.lang = i18n.locale;
    });

    $effect(keepAddress);

    onMount(startRouter);
    onMount(startVisits);

    // Only the page counts, so a change of the language is no new visit.
    $effect(() => {
        const path = shownPath;

        if (path !== undefined) {
            untrack(() => countVisit(typedOf(path), !hasPage(path), i18n.locale));
        }
    });

    // Avoids `svelte:window` because Bun's dev server leaves its window target undefined.
    $effect(() => {
        window.addEventListener("keydown", onKeydown);

        return () => window.removeEventListener("keydown", onKeydown);
    });
</script>

{#snippet count(node: NavNode)}<LearnedCount {node} />{/snippet}

<Tooltip />
<a class="skip" href="#main" onclick={skip}>{t("skipToContent")}</a>
<TopBar {pane} onSearch={() => (isSearchOpen = true)} onPreferences={() => preferences?.show()} />

<div class={["shell", { listed: shows("lists") }]}>
    <Pane {pane} isOver={!shows("lists")}>
        {#if favouritesPath}
            <a
                class={["favourites", { current: route.path === favouritesPath }]}
                href={href(favouritesPath)}
                aria-current={route.path === favouritesPath ? "page" : undefined}
                onclick={() => (pane.isOpen = false)}
            >
                <Icon name="favourite" size={18} />{titleOf(favouritesPath)}
            </a>
        {/if}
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

    <div class={["page", layout?.width, { outlined: headings.length }]}>
        <!-- The footer ends the text and not the outline beside it, which it would push under the top bar. -->
        <div class="middle">
            <main id="main" bind:this={main} tabindex="-1">
                {#if page}
                    {#key page.path}<PageView {page} {headings} {part} bind:isWhole />{/key}
                {:else if failedPath}
                    <LoadFailed />
                {:else if isLoading}
                    <Skeleton kind="page" label={t("openingPage")} />
                {:else}
                    <h1 id="page-title" tabindex="-1">{t("notFoundTitle")}</h1>
                    <p>{t("notFoundText")}</p>
                    <p><a class="home" href={href("")}>{t("notFoundHome")}</a></p>
                {/if}
            </main>

            <Footer links={settings.site.links} />
        </div>

        {#if page && headings.length}
            <div class="toc"><Toc items={headings} active={part} /></div>
        {/if}
    </div>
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

    .page {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: 56px;
        width: 100%;
        min-width: 0;
        max-width: 1600px;
        margin: 0 auto;
        padding: 0 32px;

        &.outlined {
            grid-template-columns: minmax(0, 1fr) 208px;
        }

        &.medium {
            max-width: 1228px;
        }

        &.narrow {
            max-width: 928px;
        }
    }

    // A short page fills the window, so that the footer is always at the bottom.
    .middle {
        display: flex;
        flex-direction: column;
        min-width: 0;
        min-height: calc(100dvh - var(--topbar));
    }

    main {
        flex: 1 0 auto;
        padding: 48px 0 96px;

        // Large text on a phone leaves no room for the longest words.
        overflow-wrap: break-word;

        > h1 {
            margin-bottom: 20px;
        }
    }

    .toc {
        padding-top: 48px;
    }

    .home {
        @include text-link;
    }

    // Only where the bar on top has no room for its star.
    .favourites {
        display: none;

        @include below($phone) {
            @include menu-item;

            flex: none;
            width: auto;
            margin: 8px 12px 0;
            font-weight: 600;
            text-decoration: none;

            &.current {
                @include current;
            }
        }
    }
    @include below($parts) {
        .page.outlined {
            grid-template-columns: minmax(0, 1fr);
        }

        .toc {
            display: none;
        }
    }
    @include below($tree) {
        .page {
            display: block;
            padding: 0 16px;
        }
    }
</style>
