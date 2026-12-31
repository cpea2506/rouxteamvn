<script lang="ts">
    import Segments from "./Segments.svelte";
    import { i18n, setLocale, t } from "./i18n.svelte.ts";
    import { LOCALES, type Locale } from "./types.ts";

    /** What a press does, which on the site leads to another address. */
    let { onpick = setLocale }: { onpick?: (locale: Locale) => void } = $props();
</script>

<div>
    <Segments
        options={LOCALES.map((locale) => ({ value: locale, label: locale.toUpperCase() }))}
        value={i18n.locale}
        label={t("languageLabel")}
        {onpick}
    />
</div>

<style lang="scss">
    @use "mixins" as *;

    div :global(button) {
        min-width: 36px;
        padding: 0;
        font: 600 var(--size-tiny) var(--font-mono);

        @include touch {
            min-width: $finger;
        }
    }
</style>
