<script lang="ts">
    import Icon from "../Icon.svelte";
    import type { Widgets } from "../content/widgets.ts";
    import { said } from "../i18n.svelte.ts";
    import { linkTo } from "../router.svelte.ts";

    let { items }: Widgets["buttons"] = $props();
</script>

<!-- Each one leads to a page, so it stays a link for the browser and for a screen reader. -->
{#if items.length}
    <div class="row">
        {#each items as { label, href, style, hasArrow, align }}
            <a {...linkTo(href)} class={style} style:--text={align}>
                {said(label)}
                {#if hasArrow}<Icon name="arrow-right" size={18} />{/if}
            </a>
        {/each}
    </div>
{/if}

<style lang="scss">
    @use "mixins" as *;

    .row {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;

        // Steps put them in the middle under the picture.
        justify-content: var(--middle);
    }

    a {
        @include button;

        // The colour of the step it belongs to.
        border-color: var(--tone, var(--ink));
        background: var(--tone, var(--ink));

        // Short ones are as wide as their neighbours, and two still fit beside each other on a phone.
        min-width: min(10rem, 45%);
        max-width: 100%;
        padding-block: 8px;
        justify-content: var(--text, center);
        text-align: var(--text, center);
        line-height: var(--leading-control);

        :global(svg) {
            flex: none;
            transition: transform var(--quick) var(--ease);
        }

        @include precise-pointer {
            &:hover :global(svg) {
                transform: translateX(3px);
            }
        }
    }

    .outlined {
        @include ghost;
        border-color: var(--line-strong);
    }

    .plain {
        @include ghost;
        min-width: 0;
        padding-inline: 8px;
        border-color: transparent;
        text-decoration: underline;
        text-decoration-color: color-mix(in srgb, currentColor 40%, transparent);
        text-decoration-thickness: 1px;
        text-underline-offset: 4px;
    }

    :is(.outlined, .plain) {
        @include hover-capable {
            &:hover {
                background: var(--wash);
            }
        }
    }
</style>
