<script lang="ts">
    import Segments from "../lib/Segments.svelte";
    import { dayIn } from "../lib/content/values.ts";
    import { i18n } from "../lib/i18n.svelte.ts";
    import { href } from "../lib/router.svelte.ts";
    import StatsShares from "./StatsShares.svelte";
    import { OTHER, SPANS, type Readers, type Share, type Span } from "./lessons.ts";
    import { say, type StudioKey } from "./messages.ts";

    interface Props {
        readers: Readers;
        span: Span;
        nameOf: (path: string) => string;
        onspan: (span: Span) => void;
        /** Runs as a lesson opens. */
        onopen: () => void;
    }

    let { readers, span, nameOf, onspan, onopen }: Props = $props();

    /** Pages that are listed before somebody asks for all of them. */
    const FIRST = 8;

    const id = $props.id();

    let isWhole = $state(false);

    const number = $derived(new Intl.NumberFormat(i18n.locale));
    const percent = $derived(new Intl.NumberFormat(i18n.locale, { style: "percent" }));
    const regions = $derived(new Intl.DisplayNames(i18n.locale, { type: "region" }));
    const tongues = $derived(new Intl.DisplayNames(i18n.locale, { type: "language" }));

    const countryOf = (code: string): string => regions.of(code) ?? code;
    const deviceOf = (name: string): string => say(`device-${name}` as StudioKey);

    const figures = $derived([
        { label: say("statsOnline"), value: number.format(readers.online) },
        { label: say("statsReaders"), value: number.format(readers.readers) },
        { label: say("statsOpens"), value: number.format(readers.opens) },
        { label: say("statsOffline"), value: percent.format(readers.offline / Math.max(1, readers.opens)) },
    ]);

    const most = $derived(Math.max(1, ...readers.days.map((day) => day.readers)));
    const pages = $derived(isWhole ? readers.pages : readers.pages.slice(0, FIRST));

    /** Names the largest part with its share, such as the country that most readers are in. */
    function firstOf([first, ...rest]: Share[], nameIn: (name: string) => string): string {
        if (!first) {
            return "";
        }

        const whole = rest.reduce((total, { count }) => total + count, first.count);

        return `${first.name === OTHER ? say("statsOther") : nameIn(first.name)} ${percent.format(first.count / whole)}`;
    }
</script>

{#if readers.isSample}<p class="sample">{say("statsSample")}</p>{/if}

<div class="span">
    <Segments
        options={SPANS.map((value) => ({ value, label: say("statsDays", { count: String(value) }) }))}
        value={span}
        label={say("statsReaders")}
        onpick={onspan}
    />
</div>

<dl class="figures">
    {#each figures as { label, value }}
        <div>
            <dt>{label}</dt>
            <dd>{value}</dd>
        </div>
    {/each}
</dl>
<p class="note">{say("statsOnce")}</p>

<section aria-labelledby="{id}-days">
    <h3 id="{id}-days">{say("statsByDay")}</h3>
    <div class="chart">
        <span class="most" aria-hidden="true">{number.format(most)}</span>
        <ol class={{ dense: span > 30 }}>
            {#each readers.days as day (day.day)}
                {const told = $derived(
                    say("statsDay", {
                        day: dayIn(i18n.locale, day.day),
                        readers: number.format(day.readers),
                        opens: number.format(day.opens),
                    }),
                )}
                <li data-tip={told}>
                    <span class="unseen">{told}</span>
                    <span class="bar" style:height="{(day.readers / most) * 100}%"></span>
                </li>
            {/each}
        </ol>
        <p class="ends" aria-hidden="true">
            <span>{dayIn(i18n.locale, readers.days[0]?.day ?? "")}</span>
            <span>{dayIn(i18n.locale, readers.days.at(-1)?.day ?? "")}</span>
        </p>
    </div>
</section>

<table>
    <thead>
        <tr>
            <th scope="col">{say("statsPage")}</th>
            <th scope="col" class="count">{say("statsReaders")}</th>
            <th scope="col" class="count">{say("statsOpens")}</th>
            <th scope="col" class="wide">{say("statsCountries")}</th>
            <th scope="col" class="wide">{say("statsDevices")}</th>
        </tr>
    </thead>
    <tbody>
        {#each pages as page (page.path)}
            <tr>
                <th scope="row"><a href={href(page.path)} onclick={onopen}>{nameOf(page.path)}</a></th>
                <td class="count">{number.format(page.readers)}</td>
                <td class="count">{number.format(page.opens)}</td>
                <td class="wide">{firstOf(page.countries, countryOf)}</td>
                <td class="wide">{firstOf(page.devices, deviceOf)}</td>
            </tr>
        {/each}
    </tbody>
</table>
{#if !isWhole && readers.pages.length > FIRST}
    <button type="button" class="chip" onclick={() => (isWhole = true)}>
        {say("statsMore", { count: number.format(readers.pages.length) })}
    </button>
{/if}

<div class="shares">
    <StatsShares title={say("statsCountries")} shares={readers.countries} nameOf={countryOf} />
    <StatsShares title={say("statsDevices")} shares={readers.devices} nameOf={deviceOf} />
    <StatsShares title={say("statsSources")} shares={readers.sources} nameOf={(name) => name || say("statsDirect")} />
    <StatsShares title={say("statsBrowsers")} shares={readers.browsers} />
    <StatsShares title={say("statsLanguages")} shares={readers.languages} nameOf={(code) => tongues.of(code) ?? code} />
    <StatsShares title={say("statsMissing")} shares={readers.missing} isCounted />
</div>

<style lang="scss">
    @use "mixins" as *;
    @use "stats" as *;

    @include stats-table;

    .sample {
        margin: 0 0 16px;
        padding: 12px 16px;
        border-radius: var(--radius);
        background: var(--wash);
        font-size: var(--size-control);
    }

    .span {
        max-width: 320px;
    }

    .figures {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 16px;
        margin: 20px 0 0;

        @include narrow {
            grid-template-columns: repeat(2, minmax(0, 1fr));
        }

        div {
            display: flex;
            flex-direction: column-reverse;
            justify-content: flex-end;
        }

        dt {
            color: var(--muted);
            font-size: var(--size-small);
            line-height: var(--leading-control);
        }

        dd {
            margin: 0;
            font-size: 1.75rem;
            font-weight: 600;
            line-height: var(--leading-heading);
            letter-spacing: -0.02em;
        }
    }

    section {
        margin: 24px 0;
    }

    h3 {
        margin: 0 0 8px;
        font-size: var(--size-control);
        font-weight: 600;
    }

    .chart {
        position: relative;
        padding-top: 20px;
    }

    .most {
        position: absolute;
        top: 0;
        left: 0;
    }

    .most,
    .ends {
        color: var(--muted);
        font-size: var(--size-tiny);
        font-variant-numeric: tabular-nums;
    }

    ol {
        display: flex;
        height: 140px;
        margin: 0;
        padding: 0;
        border-block: 1px solid var(--line);
        list-style: none;
    }

    // As high as the chart, since a low bar would be hard to point at.
    li {
        position: relative;
        display: flex;
        flex: 1;
        align-items: flex-end;
        justify-content: center;
        min-width: 0;
        padding-inline: 1px;

        @include hover-capable {
            &:hover .bar {
                background: var(--ink);
            }
        }
    }

    .bar {
        width: 100%;
        max-width: 24px;
        border-radius: 4px 4px 0 0;
        background: var(--muted);
    }

    .dense {
        li {
            padding-inline: 0.5px;
        }

        .bar {
            border-radius: 2px 2px 0 0;
        }
    }

    .ends {
        display: flex;
        justify-content: space-between;
        margin: 6px 0 0;
    }

    .unseen {
        @include unseen;
    }

    .chip {
        @include chip;
        margin-top: 12px;
    }

    .shares {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(min(240px, 100%), 1fr));
        gap: 24px 32px;
        margin: 32px 0 8px;
    }
</style>
