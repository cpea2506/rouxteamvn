<script lang="ts">
    import { onMount } from "svelte";
    import { cubicOut } from "svelte/easing";
    import { Tween } from "svelte/motion";
    import { isCalm } from "./calm.ts";

    interface Props {
        text: string;
        /** The number the text stands for. */
        target: number;
    }

    let { text, target }: Props = $props();

    const COUNT_MS = 900;

    let element = $state<HTMLElement>();

    /** From 0 to 1, where the text itself is shown and not a number written again. */
    const progress = new Tween(1, { duration: COUNT_MS, easing: cubicOut });

    const separator = $derived(/[.,]/.exec(text)?.[0] ?? "");

    const shown = $derived(
        progress.current === 1
            ? text
            : String(Math.round(target * progress.current)).replace(/\B(?=(\d{3})+$)/g, separator),
    );

    onMount(() => {
        const isSeen = () => element!.getBoundingClientRect().top < innerHeight;
        const isLanding = document.documentElement.dataset.first !== undefined;

        // A number that was already read must not fall back to nothing.
        if ((isLanding && isSeen()) || isCalm()) {
            return;
        }

        void progress.set(0, { duration: 0 });

        const observer = new IntersectionObserver(([entry]) => {
            if (entry?.isIntersecting) {
                observer.disconnect();
                void progress.set(1);
            }
        });

        observer.observe(element!);

        return () => observer.disconnect();
    });
</script>

<span bind:this={element} class="count" style:min-width={`${text.length}ch`}>
    <span aria-hidden="true">{shown}</span><span class="unseen">{text}</span>
</span>

<style lang="scss">
    @use "mixins" as *;

    .count {
        position: relative;
        display: inline-block;
        font-variant-numeric: tabular-nums;
    }

    .unseen {
        @include unseen;
    }
</style>
