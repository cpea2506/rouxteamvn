<script lang="ts">
    import Icon from "../lib/Icon.svelte";
    import { isSettingName } from "../lib/content/settings.ts";
    import { href } from "../lib/router.svelte.ts";
    import { calledBy } from "../lib/text.ts";
    import Avatar from "./Avatar.svelte";
    import Menu from "../lib/Menu.svelte";
    import { toneOf } from "./company.ts";
    import { addressOf, ownPageAt } from "./addresses.ts";
    import type { Colleague, Me } from "./shared/lessons.ts";
    import { say } from "./messages.ts";

    interface Props {
        me: Me;
        others: Colleague[];
        path: string;
        /** Names a lesson. */
        titleOf: (path: string) => string | undefined;
        /** Names the block somebody is in, when it is on the open page. */
        placeOf: (place: string) => string;
        /** Goes to that block. */
        onjump: (place: string) => void;
        /** Opens the settings of the account. */
        onaccount: () => void;
        /** Shows who may come in, for those who decide on it. */
        onpeople?: () => void;
        onsignout: () => void;
    }

    let { me, others, path, titleOf, placeOf, onjump, onaccount, onpeople, onsignout }: Props = $props();

    /** Faces beside the button, where more of them become a number. */
    const MOST = 3;

    const people = $derived(others.filter(({ isMe }) => !isMe));
    const own = $derived(calledBy(me.name, me.email));
    const here = $derived(people.length ? say("company", { count: people.length + 1 }) : say("companyAlone"));

    function nameOf(page: string): string {
        const own = ownPageAt(page);

        if (own) {
            return say(own);
        }

        // A lesson that is new or deleted is not in the list here yet.
        return isSettingName(page) ? say(`page-${page}`) : (titleOf(page) ?? say("anotherLesson"));
    }

    /** Says where somebody is, with the block as well on the open page. */
    const whereOf = ({ path: page, place }: Colleague): string =>
        [nameOf(page), page === path ? placeOf(place) : ""].filter(Boolean).join(" › ");
</script>

{#snippet face()}
    <span class="faces">
        <Avatar name={own} />
        {#each people.slice(0, MOST) as { client, name, activity } (client)}
            <Avatar {name} tone={toneOf(client)} isIdle={activity === "idle"} />
        {/each}
        {#if people.length > MOST}<span class="more">+{people.length - MOST}</span>{/if}
    </span>
{/snippet}

<Menu label={`${say("prefs-account")} · ${here}`} {face}>
    {#snippet children(close)}
        <div class="crowd">
            <div class="me">
                <Avatar name={own} />
                <p>
                    <strong>{own}</strong>
                    <span>{me.email}</span>
                    <span>{say(me.role)}</span>
                </p>
            </div>
            <button type="button" class="item" onclick={() => (close(), onaccount())}>
                <Icon name="person" size={18} />{say("prefs-account")}
            </button>
            {#if onpeople}
                <button type="button" class="item" aria-haspopup="dialog" onclick={() => (close(), onpeople())}>
                    <Icon name="people" size={18} />{say("people")}
                </button>
            {/if}
            {#if me.canSignOut}
                <button type="button" class="item" onclick={() => (close(), onsignout())}>
                    <Icon name="sign-out" size={18} />{say("signOut")}
                </button>
            {/if}
            <h2>{say("hereNow")}</h2>
            {#if others.length}
                <ul>
                    {#each others as each (each.client)}
                        <li>
                            <Avatar name={each.name} tone={toneOf(each.client)} isIdle={each.activity === "idle"} />
                            <a
                                href={href(addressOf(each.path))}
                                onclick={() => {
                                    if (each.path === path) {
                                        onjump(each.place);
                                    }

                                    close();
                                }}
                            >
                                <strong>{each.isMe ? say("otherTab") : each.name}</strong>
                                <span>{say(`activity-${each.activity}`)}: {whereOf(each)}</span>
                            </a>
                        </li>
                    {/each}
                </ul>
            {:else}
                <p class="alone">{say("companyAlone")}</p>
            {/if}
        </div>
    {/snippet}
</Menu>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    .faces {
        display: flex;
        align-items: center;

        > :global(* + *) {
            margin-left: -6px;
        }
    }

    .more {
        margin-left: 4px !important;
        color: var(--muted);
        font-size: var(--size-small);
    }

    .crowd {
        width: min(300px, calc(100vw - 48px));
        padding: 6px 0 2px;
    }

    .me {
        display: flex;
        gap: 12px;
        align-items: center;
        padding: 4px 12px 10px;

        p {
            display: grid;
            min-width: 0;
        }

        strong {
            color: var(--ink);
            font-size: var(--size-control);
        }

        strong,
        span {
            overflow-wrap: anywhere;
        }
    }

    h2 {
        margin: 8px 0 0;
        padding: 12px 12px 4px;
        border-top: 1px solid var(--line);
        color: var(--muted);
        font-size: var(--size-small);
        font-weight: 400;
    }

    .alone {
        padding: 0 12px 6px;
    }

    // Scrolls by itself, so the account above stays in reach.
    ul {
        display: grid;
        gap: 4px;
        max-height: 40dvh;
        margin: 0;
        padding: 0 0 0 12px;
        overflow-y: auto;
        list-style: none;
    }

    li {
        display: grid;
        grid-template-columns: auto minmax(0, 1fr);
        gap: 12px;
        align-items: center;
    }

    a {
        display: grid;
        padding: 6px 8px;
        border-radius: var(--radius-small);
        color: inherit;
        font-size: var(--size-small);
        line-height: var(--leading-control);
        text-decoration: none;

        @include hover-capable {
            &:hover {
                background: var(--wash);
            }
        }

        @include finger;

        span {
            overflow: hidden;
            color: var(--muted);
            text-overflow: ellipsis;
            white-space: nowrap;
        }
    }

    p {
        margin: 0;
        color: var(--muted);
        font-size: var(--size-small);
        line-height: var(--leading-note);
    }
</style>
