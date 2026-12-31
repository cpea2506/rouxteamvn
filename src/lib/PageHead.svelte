<script lang="ts">
    import { asset } from "$app/paths";
    import { page } from "$app/state";
    import { SITE, tabTitle } from "./identity.ts";
    import type { Locale, Localized } from "./types.ts";

    interface Version {
        locale: Locale;
        address: string;
    }

    interface Props extends Version {
        title?: string;
        description?: string;
        /** The same page in every language, where it has a translation. */
        others: Version[];
    }

    let { title, description, locale, address, others }: Props = $props();

    /** How link previews name a language. */
    const REGIONS: Localized<string> = { vi: "vi_VN", en: "en_US" };

    const fullTitle = $derived(tabTitle(title));
    const about = $derived(description ?? SITE.description[locale]);
    const urlOf = (place: string): string => new URL(place, page.url.origin).href;
</script>

<svelte:head>
    <title>{fullTitle}</title>
    <meta name="description" content={about} />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content={SITE.name} />
    <meta property="og:title" content={fullTitle} />
    <meta property="og:description" content={about} />
    <meta property="og:locale" content={REGIONS[locale]} />
    <meta property="og:url" content={urlOf(address)} />
    <meta property="og:image" content={urlOf(asset("share.png"))} />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
    <link rel="canonical" href={urlOf(address)} />
    {#each others as each (each.locale)}
        <link rel="alternate" hreflang={each.locale} href={urlOf(each.address)} />
    {/each}
</svelte:head>
