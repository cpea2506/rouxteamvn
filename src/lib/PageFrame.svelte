<script lang="ts">
    import type { Snippet } from "svelte";
    import Footer from "./Footer.svelte";
    import Toc from "./Toc.svelte";
    import type { OutlineItem } from "./content/parts.ts";
    import type { PageLayout } from "./content/types.ts";
    import { settings } from "./site.ts";

    interface Props {
        width?: PageLayout["width"];
        /** Headings to jump to, of which there are none or several. */
        headings?: OutlineItem[];
        /** Id of the part being read. */
        part?: string;
        children: Snippet;
    }

    let { width, headings = [], part = "", children }: Props = $props();
</script>

<div class={["page", width, { outlined: headings.length }]}>
    <!-- The footer ends the text and not the outline beside it, which it would push under the top bar. -->
    <div class="middle">
        <main id="main" tabindex="-1">{@render children()}</main>

        <Footer links={settings.site.links} />
    </div>

    {#if headings.length}
        <div class="toc"><Toc items={headings} active={part} /></div>
    {/if}
</div>

<style lang="scss">
    @use "mixins" as *;

    .page {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: 56px;
        width: 100%;
        min-width: 0;

        // Room beside the text and not around the page, so the colour at its top reaches both sides.
        padding-inline: max(32px, calc(50% - var(--widest, 1600px) / 2 + 32px));
        overflow: clip;

        &.outlined {
            grid-template-columns: minmax(0, 1fr) 208px;
        }

        &.medium {
            --widest: 1228px;
        }

        &.narrow {
            --widest: 928px;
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
    }

    // Begins about where the text does, below the colour at the top of the page.
    .toc {
        padding-top: 13rem;
    }

    @include narrow {
        main {
            padding-top: 24px;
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
            padding-inline: 16px;
        }
    }
</style>
