<script lang="ts">
    import { PAGE_PARTS, PAGE_WIDTHS, type PageLayout, type PagePart } from "../lib/content/types.ts";
    import { say } from "./messages.ts";
    import Segments from "../lib/Segments.svelte";

    interface Props {
        layout: PageLayout | undefined;
        onchange: (layout: PageLayout) => void;
    }

    let { layout = {}, onchange }: Props = $props();

    const hides = $derived(layout.hides ?? []);

    /** Lists the parts in one order, or the same choice made twice would look like a change. */
    const show = (part: PagePart, isShown: boolean) =>
        onchange({
            ...layout,
            hides: PAGE_PARTS.filter((each) => (each === part ? !isShown : hides.includes(each))),
        });
</script>

<section>
    <p class="note">{say("layout")}</p>
    <div class="parts">
        {#each PAGE_PARTS as part}
            <label class="check">
                <input type="checkbox" bind:checked={() => !hides.includes(part), (isShown) => show(part, isShown)} />
                {say(`part-${part}`)}
            </label>
        {/each}
    </div>
    <!-- The lists beside the text take what is left of the width, so it can only be chosen without them. -->
    {#if hides.includes("lists")}
        <div class="row">
            <span class="note" id="page-width">{say("pageWidth")}</span>
            <Segments
                options={[...PAGE_WIDTHS, null].map((value) => ({ value, label: say(`width-${value ?? "wide"}`) }))}
                value={layout.width ?? null}
                labelledby="page-width"
                onpick={(width) => onchange({ ...layout, width: width ?? undefined })}
            />
        </div>
    {/if}
</section>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    @include section;

    .check {
        @include check;
    }

    .row {
        display: grid;
        grid-template-columns: 4.5rem minmax(0, 1fr);
        align-items: center;
    }
</style>
