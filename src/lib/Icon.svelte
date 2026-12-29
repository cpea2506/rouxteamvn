<script module lang="ts">
    // 24px grid, drawn with strokes so every icon shares one weight.
    const PATHS = {
        play: "M7 4.5v15l12-7.5z",
        pause: "M8 5v14M16 5v14",
        reset: "M4 12a8 8 0 108-8M4 4v5h5",
        previous: "M18 5v14l-9-7zM6 5v14",
        next: "M6 5v14l9-7zM18 5v14",
        copy: "M9 9h10v11H9zM5 15V4h10",
        check: "M5 12.5l4.5 4.5L19 7.5",
        search: "M10.5 17a6.5 6.5 0 100-13 6.5 6.5 0 000 13zM20 20l-4.8-4.8",
        menu: "M4 7h16M4 12h16M4 17h16",
        chevron: "M6 9l6 6 6-6",
        rest: "M5 12h.01M12 12h.01M19 12h.01",
        close: "M6 6l12 12M18 6L6 18",
        sun: "M12 16a4 4 0 100-8 4 4 0 000 8zM12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4",
        auto: "M12 3a9 9 0 100 18zM12 3a9 9 0 010 18",
        sound: "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.2 4.2 0 010 6M18 6.5a7.8 7.8 0 010 11",
        "arrow-right": "M5 12h14M13 6l6 6-6 6",
        "arrow-left": "M19 12H5M11 6l-6 6 6 6",
        learned: "M12 21a9 9 0 100-18 9 9 0 000 18zM8 12.3l2.8 2.8L16 9.6",
        favourite: "M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z",
        recommend: "M8 11v9H4v-9zM8 11l4-7a2.2 2.2 0 012.2 2.7L13.5 10H18a2 2 0 012 2.4l-1.3 6a2 2 0 01-2 1.6H8",
        "back-view": "M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12V3M12 12l-8 4.5M12 12l8 4.5",
        "see-through": "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6z",
        row: "M7 4h5v15H7zM2 9h20v5H2zM17 9v5",
        undo: "M8 5L4 9l4 4M4 9h10a5 5 0 010 10h-3",
        help: "M12 21a9 9 0 100-18 9 9 0 000 18zM9.4 9.6a2.6 2.6 0 115 .8c-.5 1.3-2.4 1.6-2.4 3.2M12 16.6v.1",
        info: "M12 21a9 9 0 100-18 9 9 0 000 18zM12 11v5.5M12 7.6v.1",
        redo: "M16 5l4 4-4 4M20 9H10a5 5 0 000 10h3",
        text: "M5 6.5V5h14v1.5M12 5v14M9.5 19h5",
        heading: "M6 5v14M18 5v14M6 12h12",
        bold: "M7 5h6a3.5 3.5 0 010 7H7zM7 12h7a3.5 3.5 0 010 7H7z",
        italic: "M10 5h7M7 19h7M14 5l-4 14",
        color: "M12 4s6 6.2 6 10a6 6 0 01-12 0c0-3.8 6-10 6-10z",
        link: "M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1",
        clear: "M6 5h12M12 5v5M4 20L20 4M12 14v5",
        bullets: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",
        numbers: "M10 6h10M10 12h10M10 18h10M4 4.5h1.5V9M4 15h2.5L4 19h2.5",
        indent: "M4 5h16M11 12h9M4 19h16M4 9.5L7 12l-3 2.5",
        outdent: "M4 5h16M11 12h9M4 19h16M7 9.5L4 12l3 2.5",
        cube: "M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12v9M12 12L4 7.5M12 12l8-4.5",
        picture: "M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15.5 9h.01",
        embed: "M4 5h16v14H4zM4 9h16M10.5 11.5v5l4-2.5z",
        people: "M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM3 20c0-3.5 2.7-6 6-6s6 2.5 6 6M16 4.5a3.5 3.5 0 010 6.5M18 14.5c1.9.9 3 2.9 3 5.5",
        person: "M12 12a4 4 0 100-8 4 4 0 000 8zM4.5 20.5c0-4 3.3-6.5 7.5-6.5s7.5 2.5 7.5 6.5",
        settings:
            "M10.7 2.9h2.6l.3 2.6 1.9.8 2-1.6 1.8 1.8-1.6 2 .8 1.9 2.6.3v2.6l-2.6.3-.8 1.9 1.6 2-1.8 1.8-2-1.6-1.9.8-.3 2.6h-2.6l-.3-2.6-1.9-.8-2 1.6-1.8-1.8 1.6-2-.8-1.9-2.6-.3v-2.6l2.6-.3.8-1.9-1.6-2 1.8-1.8 2 1.6 1.9-.8zM12 14.8a2.8 2.8 0 100-5.6 2.8 2.8 0 000 5.6z",
        "sign-out": "M10 4H5v16h5M9 12h11M16 8l4 4-4 4",
        "sign-in": "M14 4h5v16h-5M4 12h11M11 8l4 4-4 4",
        key: "M8.5 19a4.5 4.5 0 100-9 4.5 4.5 0 000 9zM11.8 11.3L20 3.5M16.5 7l2.5 2.5",
        "switch-off": "M12 3.5v8M7.5 6.5a7.5 7.5 0 109 0",
        mail: "M4 6h16v12H4zM4 7l8 6 8-6",
        pencil: "M5 19v-3.5L15.5 5 19 8.5 8.5 19zM13 7.5l3.5 3.5",
        globe: "M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c2.5 2.6 3.8 5.7 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.7-3.8-9s1.3-6.4 3.8-9z",
        keyboard: "M3 6h18v12H3zM7 10h.01M10.4 10h.01M13.7 10h.01M17 10h.01M8 14.3h8",
        access: "M12 21a9 9 0 100-18 9 9 0 000 18zM12 7.2v.1M7.8 10.4c2.8.8 5.6.8 8.4 0M12 11v3M12 14l-2 3.4M12 14l2 3.4",
        plus: "M12 5v14M5 12h14",
        grip: "M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01",
        up: "M12 19V5M6 11l6-6 6 6",
        down: "M12 5v14M6 13l6 6 6-6",
        moves: "M4 5v14M9 8l4 4-4 4M15 16h5",
        result: "M4 5v14M9 12.5l3.5 3.5L20 8",
        note: "M4 5h16v14H4zM8 10h8M8 14h5",
        columns: "M4 5h7v14H4zM13 5h7v14h-7z",
        rows: "M4 5h16v6H4zM4 13h16v6H4z",
        steps: "M4 6h2M4 12h2M4 18h2M9 6h5M9 12h5M9 18h5M17 5h4v14h-4z",
        button: "M5 8h14a3 3 0 0 1 3 3v2a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3v-2a3 3 0 0 1 3-3zM8 12h8",
        part: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM16.5 13v7M13 16.5h7",
        stats: "M6 20v-7M12 20V4M18 20v-10",
        calendar: "M5 6h14v14H5zM5 10.5h14M9 3.5V7M15 3.5V7",
        divider: "M4 12h16",
        "align-start": "M4 6h16M4 12h10M4 18h13",
        "align-center": "M4 6h16M7 12h10M5.5 18h13",
        "align-end": "M4 6h16M10 12h10M7 18h13",
        lock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 017 0v3",
        marks: "M4 20h16M6 16v-3l9-9 4 4-9 9H6z",
        trash: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13",
    } as const;

    export type IconName = keyof typeof PATHS;

    const FILLED = new Set<IconName>(["play", "previous", "next"]);
</script>

<script lang="ts">
    interface Props {
        name: IconName;
        size?: number;
        /** Colour inside the lines, for an icon that shows a choice. */
        fill?: string;
    }

    let { name, size = 20, fill }: Props = $props();
</script>

<svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill={fill ?? (FILLED.has(name) ? "currentColor" : "none")}
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    focusable="false"
>
    <path d={PATHS[name]} />
</svg>
