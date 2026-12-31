<script lang="ts">
    import CubeView from "./CubeView.svelte";
    import CloseButton from "./CloseButton.svelte";
    import SettingControl from "./SettingControl.svelte";
    import { dismissible } from "./dismiss.ts";
    import { t } from "./i18n.svelte.ts";
    import { FACES, PREFERENCES, type Preferences } from "./preferences.ts";
    import type { Chosen } from "./preferences.svelte.ts";

    interface Props {
        choices: Chosen<Preferences>;
    }

    let { choices }: Props = $props();

    const LOOK = ["theme", "textSize", "contrast", "motion"] as const;
    const SOUND = ["sound", "volume"] as const;
    /** Turns some layers, so the colours and the sound can be tried. */
    const ALG = "r U R' U' r' F R F'";

    const id = $props.id();

    let dialog = $state<HTMLDialogElement>();
    /** Set as long as it can be seen, so no cube plays behind the page. */
    let isShown = $state(false);

    export function show(): void {
        isShown = true;
        dialog?.showModal();
    }
</script>

{#snippet setting(name: keyof Preferences)}
    {const setting = $derived(PREFERENCES[name])}
    <SettingControl
        {setting}
        value={choices.all[name]}
        only={setting.only?.({ ...choices.all })}
        isIdle={setting.isIdle?.({ ...choices.all })}
        say={t}
        onchange={(value) => choices.change({ ...choices.all, [name]: value })}
    />
{/snippet}

<dialog
    bind:this={dialog}
    closedby="any"
    aria-labelledby={id}
    ontransitionend={() => (isShown = Boolean(dialog?.open))}
    {@attach dismissible}
>
    <h2 {id}>{t("preferences")}</h2>
    <CloseButton onclick={() => dialog?.close()} />

    {#if isShown}
        <div class="content">
            <section aria-labelledby="{id}-look">
                <h3 id="{id}-look">{t("prefs-appearance")}</h3>
                {#each LOOK as name (name)}{@render setting(name)}{/each}
            </section>
            <section aria-labelledby="{id}-cubes">
                <h3 id="{id}-cubes">{t("prefs-cubes")}</h3>
                {@render setting("cubeStyle")}
                {@render setting("cubeFinish")}
                {@render setting("cubeView")}
                {@render setting("places")}
                <div class="cubes">
                    <div class="faces">
                        {#each FACES as name (name)}{@render setting(name)}{/each}
                    </div>
                    <div class="sample" role="group" aria-label={t("sampleCube")}>
                        <!-- Starts anew, so a view chosen on it does not hide the one chosen here. -->
                        {#key choices.all.cubeView}
                            <CubeView alg={ALG} label={t("sampleCube")} showMoves={false} size="card" />
                        {/key}
                    </div>
                </div>
                {#each SOUND as name (name)}{@render setting(name)}{/each}
            </section>
        </div>
        <footer>
            <button
                type="button"
                class="chip"
                disabled={choices.isUsual}
                onclick={() => choices.reset(Object.keys(PREFERENCES) as (keyof Preferences)[])}
            >
                {t("restore")}
            </button>
            <p class="note">{t("preferencesNote")}</p>
        </footer>
    {/if}
</dialog>

<style lang="scss">
    @use "mixins" as *;

    // Below this the two groups stand one below the other.
    $beside: 920px;

    dialog {
        @include dialog(940px, flex);
        flex-direction: column;
        padding: 0;
        overflow: hidden;
    }

    h2 {
        padding: 22px 60px 16px 28px;
    }

    .content {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr);
        gap: 28px 48px;
        padding: 0 28px 28px;
        flex: 0 1 auto;
        min-height: 0;
        overflow: auto;
        overscroll-behavior: contain;

        @include below($beside) {
            grid-template-columns: minmax(0, 1fr);
        }
    }

    section {
        display: grid;
        gap: 20px;
        align-content: start;
    }

    h3 {
        margin: 0;
        font-size: var(--size-lead);
        font-weight: 600;
    }

    .note {
        @include note;
    }

    .cubes {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 232px;
        gap: 8px 24px;
        align-items: start;

        @include below(480px) {
            grid-template-columns: minmax(0, 1fr);
        }
    }

    .faces {
        display: grid;
        gap: 6px;
    }

    .sample {
        width: min(100%, 240px);
        margin-inline: auto;
    }

    // Below what scrolls, so it stays where it is whatever is chosen.
    footer {
        display: flex;
        flex-wrap: wrap;
        gap: 8px 16px;
        align-items: center;
        padding: 16px 28px;
        border-top: 1px solid var(--line);
    }

    .chip {
        @include chip;
    }
</style>
