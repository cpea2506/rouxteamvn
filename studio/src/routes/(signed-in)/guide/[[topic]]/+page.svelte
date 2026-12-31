<script lang="ts">
    import Guide from "#studio/Guide.svelte";
    import type { PageProps } from "./$types";

    let { params }: PageProps = $props();
</script>

<Guide id={params.topic ?? ""} />
