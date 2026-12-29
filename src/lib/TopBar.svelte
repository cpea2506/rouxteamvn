<script lang="ts">
    import { scrollY } from "svelte/reactivity/window";
    import Brand from "./Brand.svelte";
    import Icon from "./Icon.svelte";
    import Languages from "./Languages.svelte";
    import PaneButton from "./PaneButton.svelte";
    import { t } from "./i18n.svelte.ts";
    import { SITE } from "./identity.ts";
    import type { LessonPane } from "./lesson-pane.svelte.ts";
    import { href, route } from "./router.svelte.ts";
    import { favouritesPath, titleOf } from "./site.ts";
    import { isMac } from "./system.ts";

    interface Props {
        pane: LessonPane;
        onSearch: () => void;
        onPreferences: () => void;
    }

    let { pane, onSearch, onPreferences }: Props = $props();

    const keys = isMac ? "⌘ K" : "Ctrl K";

    const [first, ...rest] = SITE.name.split(" ");

    /** Decides on the hairline, which has nothing to part until the page slides under the bar. */
    const isScrolled = $derived((scrollY.current ?? 0) > 0);
</script>

<header class={["topbar", { scrolled: isScrolled }]}>
    <PaneButton {pane} />

    <Brand href={href("")} label={t("homeLabel", { name: SITE.name })}>
        <span class="name">{first} <span class="muted">{rest.join(" ")}</span></span>
    </Brand>

    <div class="actions">
        <button
            type="button"
            class="search"
            onclick={onSearch}
            aria-label={t("searchButtonLabel", { keys })}
            data-tip={t("searchButtonLabel", { keys })}
        >
            <Icon name="search" size={18} />
            <span class="label">{t("searchButton")}</span>
            <kbd>{keys}</kbd>
        </button>

        <Languages />

        {#if favouritesPath}
            <a
                class={["icon-button favourites", { active: route.path === favouritesPath }]}
                href={href(favouritesPath)}
                aria-current={route.path === favouritesPath ? "page" : undefined}
                aria-label={titleOf(favouritesPath)}
                data-tip={titleOf(favouritesPath)}
            >
                <Icon name="favourite" />
            </a>
        {/if}

        <button
            type="button"
            class="icon-button"
            onclick={onPreferences}
            aria-label={t("preferences")}
            data-tip={t("preferences")}
        >
            <Icon name="settings" />
        </button>
    </div>
</header>

<style lang="scss">
    @use "mixins" as *;

    .topbar {
        position: sticky;
        top: 0;
        z-index: 30;
        display: flex;
        align-items: center;
        gap: 16px;
        height: var(--topbar);
        padding: 0 20px;
        container: bar / inline-size;

        @include glass-bar;
    }

    .actions {
        display: flex;
        align-items: center;
        gap: 6px;
        margin-left: auto;
    }

    .search {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        height: 40px;
        padding: 0 10px 0 12px;
        border: 0;
        border-radius: var(--radius-full);
        background: var(--wash);
        color: var(--muted);
        cursor: pointer;

        @include pressable;

        @include touch {
            height: $finger;
        }
    }

    @include hover-capable {
        .search:hover {
            background: var(--line);
            color: var(--ink);
        }
    }

    kbd {
        @include keycap;
    }

    @include below($bar) {
        .label,
        kbd {
            display: none;
        }

        .search {
            width: 40px;
            padding: 0;
            justify-content: center;

            @include touch {
                width: $finger;
            }
        }
    }

    // The name stands in two lines before it gives way to the controls, which a phone needs more.
    // The favourites are in the list of lessons there.
    @include below($phone) {
        .favourites {
            display: none;
        }

        .name {
            display: inline-grid;
            font-size: var(--size-small);
            line-height: var(--leading-title);
            vertical-align: middle;
        }
    }

    // The switch beside it still tells the language.
    @include below(375px) {
        .topbar :global(sup) {
            display: none;
        }
    }

    @include cramped(21.8rem) {
        .name {
            display: none;
        }
    }

    @include below(430px) {
        .topbar {
            gap: 8px;
            padding: 0 10px;
        }

        .actions {
            gap: 2px;
        }
    }

    // The smallest phones have just enough room for every control at its full size.
    @include below(340px) {
        .topbar {
            gap: 2px;
            padding: 0 2px;
        }
    }
</style>
