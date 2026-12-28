<script lang="ts">
    import Icon from "./Icon.svelte";
    import { t } from "./i18n.svelte.ts";
    import type { LessonPane } from "./lesson-pane.svelte.ts";

    interface Props {
        pane: LessonPane;
        class?: string;
    }

    let { pane, class: extra }: Props = $props();
</script>

<button
    type="button"
    class={["icon-button tree-button", extra]}
    aria-expanded={pane.isShown}
    aria-label={t("lessons")}
    data-tip={t("lessons")}
    onclick={() => pane.toggle()}
    {@attach pane.opener}
>
    <Icon name={pane.isOpen ? "close" : "menu"} />
</button>

<style lang="scss">
    @use "mixins" as *;

    .tree-button {
        margin: 0 -4px 0 -8px;

        @include below($bar) {
            margin: 0;
        }
    }
</style>
