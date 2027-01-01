<script lang="ts">
    import type { Attachment } from "svelte/attachments";
    import type { Widget as WidgetData } from "../lib/content/widgets.ts";
    import { localized } from "../lib/types.ts";
    import Widget from "../lib/widgets/Widget.svelte";
    import { provideWidgetSite, type WidgetSite } from "../lib/widgets/site.ts";
    import { say } from "./messages.ts";
    import { chosenOf } from "./panel.svelte.ts";
    import { WIDGETS, isUnfilled } from "./shared/forms.ts";

    interface Props {
        widget: WidgetData;
        site: WidgetSite;
        /** Whether the part is selected, which shows the one button that the panel is about. */
        isSelected: boolean;
    }

    let { widget, site, isSelected }: Props = $props();

    // svelte-ignore state_referenced_locally
    provideWidgetSite(site);

    const nameless = $derived(localized(() => say("newButton")));

    /** The part as it is drawn, where a button without a text yet still has to be seen. */
    const shown = $derived<WidgetData>(
        widget.kind === "buttons"
            ? {
                  ...widget,
                  data: {
                      ...widget.data,
                      items: widget.data.items.map((item) => ({
                          ...item,
                          label: Object.values(item.label).some(Boolean) ? item.label : nameless,
                      })),
                  },
              }
            : widget,
    );

    const chosen = $derived(isSelected && widget.kind === "buttons" ? chosenOf(widget.data) : undefined);

    const markChosen: Attachment = (card) => {
        const button = chosen === undefined ? undefined : card.querySelectorAll("a")[chosen];

        button?.classList.add("chosen");

        return () => button?.classList.remove("chosen");
    };
</script>

{#if isUnfilled(WIDGETS[widget.kind], widget.data)}
    <p>{say("unfilled")}</p>
{:else}
    <div {@attach markChosen}><Widget widget={shown} /></div>
{/if}

<style lang="scss">
    p {
        margin: 28px 0;
        padding: 20px;
        border: 1px dashed var(--line-strong);
        border-radius: var(--radius);
        color: var(--muted);
        text-align: center;
    }
</style>
