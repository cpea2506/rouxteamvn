<script lang="ts">
    import { onMount } from "svelte";

    interface Props {
        /** What is on its way, whose shape stands in its place. */
        kind: "page" | "practice" | "cubes" | "form";
        /** Says what is loading, for a screen reader. */
        label: string;
    }

    let { kind, label }: Props = $props();

    /** Milliseconds before anything shows, since most of what is asked for is there sooner. */
    const PATIENCE = 250;

    const LINES = {
        page: ["title", "line", "line", "line short", "cube", "line", "line short"],
        practice: ["cube", "line short", "options"],
        cubes: ["cube", "cube"],
        form: ["line short", "field", "line short", "field", "line short", "field"],
    };

    let isLate = $state(false);

    onMount(() => {
        const timer = setTimeout(() => (isLate = true), PATIENCE);

        return () => clearTimeout(timer);
    });
</script>

<div class={["skeleton", kind, { late: isLate }]}>
    <p class="unseen" role="status">{isLate ? label : ""}</p>
    {#each LINES[kind] as line}<div class={line} aria-hidden="true"></div>{/each}
</div>

<style lang="scss">
    @use "mixins" as *;

    // Keeps its room from the start, so nothing moves when it shows or when the content is there.
    .skeleton {
        display: grid;
        align-content: start;
        gap: 14px;
        max-width: 48rem;
        opacity: 0;

        &.late {
            opacity: 1;
            transition: opacity var(--quick);
            animation: breathe 1.8s ease-in-out infinite alternate;
        }

        @include calm {
            animation: none !important;
        }

        > div {
            height: 14px;
            border-radius: var(--radius-small);
            background: var(--wash);
        }

        > .title {
            width: 60%;
            height: $finger;
            margin-bottom: 24px;
        }

        > .short {
            width: 40%;
        }

        > .cube {
            width: 240px;
            max-width: 100%;
            height: 240px;
            margin-block: 20px;
            border-radius: var(--radius-lg);
        }

        > .field {
            height: $finger;
            margin-bottom: 10px;
            border-radius: var(--radius);
        }

        > .options {
            height: 112px;
            border-radius: var(--radius);
        }
    }

    // As high as a window, or the end of the site would come up while a page is on its way.
    .page {
        min-height: 100dvh;
    }

    .cubes {
        grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
        max-width: none;
    }

    .practice {
        grid-template-columns: minmax(220px, 380px) 1fr;
        column-gap: 32px;
        max-width: none;

        > .cube {
            grid-row: span 3;
            width: 100%;
            height: auto;
            aspect-ratio: 1;
            margin: 0;
        }

        @include narrow {
            grid-template-columns: minmax(0, 1fr);
        }
    }

    .unseen {
        @include unseen;
    }

    @keyframes breathe {
        to {
            opacity: 0.55;
        }
    }
</style>
