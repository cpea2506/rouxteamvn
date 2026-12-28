<script lang="ts">
    import type { ComponentProps } from "svelte";
    import { exact, hueOf, shade } from "./content/palette.ts";
    import Menu from "./Menu.svelte";
    import Palette from "./Palette.svelte";
    import { t } from "./i18n.svelte.ts";

    interface Props extends ComponentProps<typeof Palette> {
        label: string;
        /** The colour that stands while none is chosen. */
        usual?: string;
    }

    let { label, usual, value, none = "noColor", isExact, onpick, ...palette }: Props = $props();

    const name = $derived.by(() => {
        const hue = value ? hueOf(value) : undefined;

        if (hue) {
            return t(`hue-${hue}`);
        }

        return t(value ? "ownColor" : none);
    });
</script>

<Menu {label} caption="" chosen={name} fill={(isExact ? exact : shade)(value ?? usual)}>
    {#snippet children(close)}
        <Palette
            {value}
            {none}
            {isExact}
            {...palette}
            onpick={(color) => {
                onpick(color);
                close();
            }}
        />
    {/snippet}
</Menu>
