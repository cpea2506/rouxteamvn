<script lang="ts">
    import Icon from "./Icon.svelte";
    import { t } from "./i18n.svelte.ts";

    interface Props {
        onclick: () => void;
    }

    let { onclick }: Props = $props();
</script>

<button type="button" class="icon-button close" aria-label={t("dismiss")} data-tip={t("dismiss")} {onclick}>
    <Icon name="close" />
</button>

<style lang="scss">
    // The same corner in every window.
    .close {
        position: absolute;
        top: 12px;
        right: 12px;
        z-index: 2;
    }
</style>
