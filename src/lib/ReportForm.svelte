<script lang="ts">
    import { onMount, tick } from "svelte";
    import { STUDIO_URL } from "$app/env/public";
    import { onNavigate } from "$app/navigation";
    import Icon from "./Icon.svelte";
    import { dismissible } from "./dismiss.ts";
    import { i18n, t } from "./i18n.svelte.ts";
    import { MAX_REPORT, isReportLink, sendReport } from "./report.ts";
    import { read, route } from "./router.svelte.ts";
    import { SITE } from "./identity.ts";
    import { titleOf } from "./site.ts";

    let dialog = $state<HTMLDialogElement>();
    let field = $state<HTMLTextAreaElement>();
    /** What the report is about, taken when the form opens. */
    let place = $state.raw({ path: "", anchor: "" });
    /** The cube used last on a page, which a mistake is most likely about. */
    let used = { path: "", cube: "" };
    /** Where the reader comes from. */
    let trail = { path: "", anchor: "" };
    let text = $state("");
    let close = $state<HTMLButtonElement>();
    /** As high as the form was, so nothing jumps when the thanks take its place. */
    let height = $state(0);
    let step = $state<"writing" | "sending" | "failed" | "sent">("writing");

    const cube = $derived(
        place.anchor && document.getElementById(place.anchor)?.querySelector("figcaption .title")?.textContent.trim(),
    );

    const name = $derived([place.path ? titleOf(place.path) : SITE.name, cube].filter(Boolean).join(" › "));

    /** Opens the form for the page on screen, or for the one before it, which is what a link in a text means. */
    function show(isOwn: boolean): void {
        const { path, anchor } = !isOwn && trail.path ? trail : route;
        // An address can lead to a cube as well, while a heading in it says little about where somebody reads now.
        const opened = document.getElementById(anchor)?.matches("figure") ? anchor : "";

        place = { path, anchor: used.path === path ? used.cube : opened };

        if (step === "sent") {
            step = "writing";
        }

        dialog?.showModal();
        field?.focus();
    }

    onNavigate(({ to }) => {
        if (to && read(to.url).path !== route.path) {
            trail = { path: route.path, anchor: route.anchor };
        }
    });

    onMount(() => {
        const open = (event: MouseEvent): void => {
            const { target, button, ctrlKey, metaKey, shiftKey } = event;
            const link = target instanceof Element ? target.closest<HTMLAnchorElement>("a[href]") : null;

            if (link && !button && !ctrlKey && !metaKey && !shiftKey && isReportLink(read(link))) {
                event.preventDefault();
                show(link.dataset.about === "page");
            }
        };

        const remember = ({ target }: Event): void => {
            const cube = target instanceof Element ? target.closest("figure[id]")?.id : undefined;

            used = cube ? { path: route.path, cube } : used;
        };

        // Comes before Kit, which would leave the page for the address of the link.
        document.addEventListener("click", open, true);
        document.addEventListener("pointerdown", remember);
        document.addEventListener("focusin", remember);

        if (isReportLink(route)) {
            show(true);
        }

        return () => {
            document.removeEventListener("click", open, true);
            document.removeEventListener("pointerdown", remember);
            document.removeEventListener("focusin", remember);
        };
    });

    async function send(event: SubmitEvent): Promise<void> {
        event.preventDefault();

        if (step === "sending" || !text.trim()) {
            return;
        }

        step = "sending";

        if (await sendReport(new URL("/api/report", STUDIO_URL).href, { ...place, locale: i18n.locale, text })) {
            height = dialog?.querySelector("form")?.offsetHeight ?? 0;
            step = "sent";
            text = "";
            await tick();
            close?.focus();
        } else {
            step = "failed";
        }
    }
</script>

<!-- A press beside it must not lose what is half written. -->
<dialog
    id="report"
    bind:this={dialog}
    closedby={text.trim() ? "closerequest" : "any"}
    aria-labelledby="report-title"
    {@attach dismissible}
>
    <form onsubmit={send} style:min-height={step === "sent" ? `${height}px` : undefined}>
        <h2 id="report-title">{t("reportTitle")}</h2>
        {#if step === "sent"}
            <p class="sent" role="status"><Icon name="learned" size={22} />{t("reportSent")}</p>
            <div class="buttons">
                <button type="button" class="button" bind:this={close} onclick={() => dialog?.close()}>
                    {t("dismiss")}
                </button>
            </div>
        {:else}
            <p class="note">{t("reportPlace", { page: name })}</p>
            <label>
                <span>{t("reportText")}</span>
                <textarea
                    rows="5"
                    required
                    maxlength={MAX_REPORT}
                    aria-describedby="report-note"
                    bind:this={field}
                    bind:value={() => text, (next) => ((text = next), step === "failed" && (step = "writing"))}
                ></textarea>
            </label>
            <p class="note bad failure" id="report-note" role="status">
                {#if step === "failed"}{t("reportFailed")}{/if}
            </p>
            <div class="buttons">
                <button type="button" class="button ghost" onclick={() => dialog?.close()}>{t("reportCancel")}</button>
                <button class="button" disabled={step === "sending" || !text.trim()}>
                    {t(step === "sending" ? "reportSending" : "reportSend")}
                </button>
            </div>
        {/if}
    </form>
</dialog>

<style lang="scss">
    @use "mixins" as *;

    dialog {
        @include dialog(480px);
    }

    form {
        display: flex;
        flex-direction: column;
        gap: 14px;
    }

    .note {
        margin: 0;
    }

    // Stays on the page without a text, so a screen reader notices when one comes.
    .failure:empty {
        margin-top: -14px;
    }

    label {
        @include labelled;
    }

    textarea {
        @include field;

        display: block;
        min-height: 120px;
        padding: 10px 14px;

        // Smaller letters make a phone zoom in on the field.
        font-size: max(16px, 1em);
        line-height: var(--leading-note);
        resize: vertical;
    }

    .sent {
        display: flex;
        gap: 10px;
        align-items: center;
        margin: 0;
        font-size: var(--size-lead);
    }

    .buttons {
        margin-top: auto;
    }
</style>
