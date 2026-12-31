<script lang="ts">
    import LoadFailed from "#lib/LoadFailed.svelte";
</script>

<!-- Without it the error page further out would take the place of the editor, with all that is not
saved in it. -->
<div>
    <LoadFailed />
</div>

<style lang="scss">
    @use "studio" as *;

    div {
        @include lesson-place;
    }
</style>
