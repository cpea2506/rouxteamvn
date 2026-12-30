<script lang="ts">
    import Icon from "./Icon.svelte";
    import { Copying } from "./copying.svelte.ts";
    import { t } from "./i18n.svelte.ts";

    interface Props {
        address: string;
    }

    let { address }: Props = $props();

    const copying = new Copying();

    const label = $derived(t(copying.isDone ? "copied" : "copySection"));

    async function copy(event: MouseEvent & { currentTarget: HTMLAnchorElement }): Promise<void> {
        const { href } = event.currentTarget;

        if (event.ctrlKey || event.metaKey || event.shiftKey) {
            return;
        }

        event.preventDefault();

        // Opened instead, the address is at least in the bar of the browser.
        if (!(await copying.copy(href))) {
            location.assign(href);
        }
    }
</script>

<a class="copy-link" href={address} aria-label={label} data-tip={label} onclick={copy}>
    <Icon name={copying.isDone ? "check" : "link"} size={16} />
</a>

<style lang="scss">
    @use "mixins" as *;

    a {
        position: relative;
        display: inline-block;
        margin-left: 8px;
        color: var(--muted);
        line-height: 1;
        vertical-align: -0.1em;
        transition: opacity var(--quick) var(--ease);

        @include precise-pointer {
            opacity: 0;

            &:hover {
                color: var(--ink);
            }
        }

        // Reaches a finger without making the heading higher.
        &::before {
            content: "";
            position: absolute;
            inset: 50% auto auto 50%;
            width: $finger;
            height: $finger;
            transform: translate(-50%, -50%);
        }
    }

    :global(:hover) > a,
    a:focus-visible {
        opacity: 1;
    }
</style>
