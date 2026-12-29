<script lang="ts">
    import Icon from "../lib/Icon.svelte";
    import { href, route } from "../lib/router.svelte.ts";
    import { ownPageAt } from "./addresses.ts";
    import { guideAt, type Topic } from "./guide.ts";
    import { say } from "./messages.ts";

    interface Props {
        topic: Topic;
    }

    let { topic }: Props = $props();
</script>

<!-- Beside the heading it explains. The guide shows the same headings and needs no way to itself. -->
{#if ownPageAt(route.path) !== "guide"}
    <a href={href(guideAt(topic))} aria-label={say("guide")} data-tip={say("guide")}>
        <Icon name="help" size={16} />
    </a>
{/if}

<style lang="scss">
    @use "mixins" as *;

    a {
        display: inline-grid;
        place-items: center;
        width: 30px;
        height: 30px;
        margin-block: -7px;
        border-radius: 50%;
        color: var(--muted);
        vertical-align: middle;

        @include pressable;

        @include touch {
            width: $finger;
            height: $finger;
            margin-block: -12px;
        }

        @include hover-capable {
            &:hover {
                background: var(--wash);
                color: var(--ink);
            }
        }
    }
</style>
