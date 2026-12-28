<script lang="ts">
    import type { Snippet } from "svelte";
    import Icon, { type IconName } from "./Icon.svelte";

    interface Props {
        label: string;
        icon?: IconName;
        /** Words on the button instead of the icon, for a menu that shows what is chosen. */
        caption?: string;
        /** What is chosen, for those who cannot see the colour that shows it. */
        chosen?: string;
        /** What stands on the button instead of an icon or words. */
        face?: Snippet;
        /** Name beside the icon, where there is room for it. */
        word?: string;
        /** Colour inside the icon or before the words, for a menu that chooses one. */
        fill?: string;
        isActive?: boolean;
        /** Set for a menu that adds to the button before it. */
        isNarrow?: boolean;
        disabled?: boolean;
        /** Dragging the button, for the handle that moves a block. */
        ondragstart?: (event: DragEvent) => void;
        ondragend?: () => void;
        children: Snippet<[close: () => void]>;
    }

    let {
        label,
        icon,
        caption,
        chosen,
        face,
        word,
        fill,
        isActive = false,
        isNarrow = false,
        disabled = false,
        ondragstart,
        ondragend,
        children,
    }: Props = $props();

    const id = $props.id();

    let panel = $state<HTMLDivElement>();
    let isOpen = $state(false);
    /** Counts the openings, so each starts afresh while a closing menu keeps what it shows. */
    let openings = $state(0);

    const close = () => panel?.hidePopover();

    function prepare(event: ToggleEvent): void {
        isOpen = event.newState === "open";

        if (isOpen) {
            openings += 1;
        }
    }

    let trigger = $state<HTMLButtonElement>();
    /** Set while the click is still to come that belongs to the press that opened the menu. */
    let isPressed = false;
    /** What a held mouse is on, which is chosen when it lets go. */
    let over: Element | undefined;

    const itemAt = ({ target }: PointerEvent): Element | undefined =>
        (target instanceof Element && panel?.contains(target) && target.closest("button:not(:disabled), a[href]")) ||
        undefined;

    /** Opens at once for a mouse, which can slide to an item and let go there. */
    function onPress(event: PointerEvent): void {
        if (event.button || event.pointerType !== "mouse" || ondragstart || isOpen) {
            return;
        }

        isPressed = true;
        panel?.showPopover();
        addEventListener("pointermove", onSlide);
        addEventListener("pointerup", onRelease, { once: true });
    }

    function mark(next: Element | undefined): void {
        over?.removeAttribute("data-over");
        next?.setAttribute("data-over", "");
        over = next;
    }

    const onSlide = (event: PointerEvent): void => mark(itemAt(event));

    function onRelease(event: PointerEvent): void {
        const item = itemAt(event);

        isPressed = event.target instanceof Element && Boolean(trigger?.contains(event.target));
        removeEventListener("pointermove", onSlide);
        mark(undefined);

        if (item instanceof HTMLElement) {
            item.click();
        } else if (!isPressed && !panel?.contains(event.target as Element)) {
            close();
        }
    }

    /** The press has opened the menu already, which the click after it would close. */
    function onClick(event: MouseEvent): void {
        if (isPressed) {
            event.preventDefault();
        }

        isPressed = false;
    }

    // The text answers Escape before the browser would, so the menu has to hear it first.
    function onKeydown(event: KeyboardEvent): void {
        if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            close();
        }
    }

    $effect(() => {
        if (!isOpen) {
            return;
        }

        addEventListener("keydown", onKeydown, true);

        return () => removeEventListener("keydown", onKeydown, true);
    });
</script>

<!-- Pressing keeps the focus in the text, so the selection stays visible. -->
<button
    type="button"
    class={[
        caption === undefined ? "icon-button" : "caption",
        { active: isActive, open: isOpen, narrow: isNarrow, worded: word || face },
    ]}
    {disabled}
    draggable={Boolean(ondragstart)}
    aria-label={[label, chosen ?? caption].filter(Boolean).join(": ")}
    data-tip={label}
    popovertarget={id}
    bind:this={trigger}
    style:anchor-name={`--${id}`}
    onmousedown={(event) => !ondragstart && event.preventDefault()}
    onpointerdown={onPress}
    onclick={onClick}
    {ondragstart}
    {ondragend}
>
    {#if caption !== undefined}
        {#if chosen}<i class={{ empty: !fill }} style:background={fill}></i>{/if}
        {#if caption}<span>{caption}</span>{/if}
        <Icon name="chevron" size={16} />
    {/if}
    {@render face?.()}
    {#if icon}<Icon name={icon} {fill} size={isNarrow ? 16 : 20} />{word}{/if}
</button>
<div {id} popover="auto" class="menu" style:position-anchor={`--${id}`} bind:this={panel} onbeforetoggle={prepare}>
    {#if openings}{#key openings}{@render children(close)}{/key}{/if}
</div>

<style lang="scss">
    @use "mixins" as *;

    // As wide as what it shows, such as the faces of several people.
    .worded {
        width: auto;
        min-width: 40px;
        padding-inline: 6px;

        @include touch {
            min-width: $finger;
        }
    }

    .icon-button.open {
        background: var(--wash);
    }

    .caption {
        @include chip;
        gap: 4px;
        justify-content: space-between;
        padding-right: 8px;

        :global(svg) {
            flex: none;
            transition: transform var(--quick) var(--ease);
        }

        &.open {
            background: var(--wash);

            :global(svg) {
                transform: rotate(180deg);
            }
        }

        i {
            flex: none;
            width: 12px;
            height: 12px;
            margin-right: 4px;
            border-radius: 50%;

            // Seen on every ground, whatever its own colour is.
            &:not(.empty) {
                box-shadow: 0 0 0 1px var(--line-strong);
            }

            &.empty {
                border: 1px dashed var(--line-strong);
            }
        }

        > span {
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
    }

    .menu {
        @include beside-button;

        :global(.item) {
            @include menu-item;
        }

        // A mouse that slid here with its button held.
        :global(.item[data-over]:not([aria-pressed="true"], [aria-current])) {
            background: var(--wash);
        }
        :global(.item[aria-pressed="true"]) {
            @include chosen;
        }

        :global(.form) {
            display: grid;
            gap: 10px;
            width: 280px;
            max-width: 100%;
            padding: 8px;
        }
    }
</style>
