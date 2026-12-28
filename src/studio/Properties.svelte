<script lang="ts">
    import Self from "./Properties.svelte";
    import Told from "./Told.svelte";
    import type { Property } from "./guide.ts";
    import { say } from "./messages.ts";

    interface Props {
        properties: Property[];
    }

    let { properties }: Props = $props();

    /** By the tab they are on, in the order of the panel. */
    const groups = $derived([...Map.groupBy(properties, ({ tab }) => tab)]);

    const named = (name: Property["values"][number]): string => (typeof name === "string" ? say(name) : name.value);
</script>

{#each groups as [tab, listed] (tab)}
    {#if tab}<h3>{say(tab)}</h3>{/if}
    <dl>
        {#each listed as property}
            <div class={{ wide: property.inner }}>
                <dt>
                    {say(property.label)}{#if property.isRequired}{" "}<span class="star" aria-hidden="true">
                            *
                        </span>{/if}
                </dt>
                <dd>
                    {property.values.map(named).join(" · ")}
                    {#if property.unit}{say(property.unit)}{/if}
                    {#if property.about}<span class="more"><Told text={property.about} /></span>{/if}
                    {#if property.help}<span class="more">{say(property.help)}</span>{/if}
                    {#if property.inner}<Self properties={property.inner} />{/if}
                </dd>
            </div>
        {/each}
    </dl>
{/each}

<style lang="scss">
    @use "mixins" as *;

    dl {
        margin: 0;
        font-size: var(--size-control);
        line-height: var(--leading-note);
    }

    h3 {
        margin: 0 0 8px;
        font-size: var(--size-control);
    }

    dl + h3 {
        margin-top: 28px;
    }

    // The name on the left and what it does on the right, so the names can be read down.
    div {
        display: grid;
        grid-template-columns: minmax(0, 14rem) minmax(0, 1fr);
        gap: 2px 32px;
        padding: 10px 0;
        border-top: 1px solid var(--line);

        @include narrow {
            grid-template-columns: minmax(0, 1fr);
        }
    }

    .wide {
        grid-template-columns: minmax(0, 1fr);
    }

    dt {
        font-weight: 600;
    }

    dd {
        margin: 0;
        color: var(--muted);
        max-width: 44rem;

        :global(dl) {
            margin: 8px 0 0;
        }
    }

    .wide > dd {
        max-width: none;
    }

    .more {
        display: block;
        font-size: var(--size-small);
    }

    .more:first-child {
        font-size: inherit;
    }
</style>
