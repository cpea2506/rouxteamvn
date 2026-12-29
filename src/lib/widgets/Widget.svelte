<script lang="ts">
    import type { Mark } from "../content/types.ts";
    import type { Widget } from "../content/widgets.ts";
    import LoadFailed from "../LoadFailed.svelte";
    import Skeleton from "../Skeleton.svelte";
    import { t } from "../i18n.svelte.ts";
    import Buttons from "./Buttons.svelte";
    import Continue from "./Continue.svelte";
    import Favourites from "./Favourites.svelte";
    import Practice from "./Practice.svelte";

    interface Props {
        widget: Widget;
        mark?: Mark;
    }

    let { widget, mark }: Props = $props();
</script>

<div class={["widget", widget.kind, mark]}>
    {#if widget.kind === "buttons"}
        <Buttons {...widget.data} />
    {:else if widget.kind === "practice"}
        <Practice {...widget.data} />
    {:else if widget.kind === "solving"}
        <!-- Only a page that has it loads the solver. -->
        {#await import("./Solving.svelte")}
            <Skeleton kind="practice" label={t("solvingWaiting")} />
        {:then { default: Solving }}
            <Solving {...widget.data} />
        {:catch}
            <LoadFailed />
        {/await}
    {:else if widget.kind === "favourites"}
        <Favourites />
    {:else if widget.kind === "continue"}
        <Continue />
    {:else if widget.kind === "divider"}
        <hr />
    {:else}
        {widget satisfies never}
    {/if}
</div>

<style lang="scss">
    .widget {
        margin: 28px 0;
        font-size: 1rem;
        line-height: var(--leading-short);

        // A part looks the same in a column as on a small screen.
        container-type: inline-size;
    }

    // Stand as close to the text as a line of it, and as wide as they are where a column fits what is in it.
    .buttons {
        margin: 1.4em 0;
        container-type: normal;
    }

    hr {
        height: 1px;
        margin: 40px 0;
        border: 0;
        background: var(--line);
    }
</style>
