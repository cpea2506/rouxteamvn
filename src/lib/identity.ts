import type { Localized } from "./types.ts";

interface Identity {
    name: string;
    /** What search engines and link previews tell about the site. */
    description: Localized<string>;
    /** The lines at the end of every page. */
    footer: readonly Localized<string>[];
}

/** What the site is, which stays the same whatever its lessons say. Everything else is set in Studio. */
export const SITE: Identity = {
    name: "Roux Team VN",
    description: {
        vi: "Hướng dẫn phương pháp Roux bằng tiếng Việt: FB, SB, CMLL, LSE, kèm rubik 3D xoay được.",
        en: "A guide to the Roux method: FB, SB, CMLL and LSE, with 3D cubes you can turn.",
    },
    footer: [
        { vi: "Nội dung thuộc về Roux Team VN.", en: "The content belongs to Roux Team VN." },
        {
            vi: "Rubik 3D được viết riêng cho trang này. Mã nguồn theo giấy phép MIT.",
            en: "The 3D cube is custom built. The source code is under the MIT license.",
        },
    ],
};

/** Returns the title of a tab and of a shared link, where the home page goes by the name of the site alone. */
export const tabTitle = (name = ""): string => (name ? `${name} · ${SITE.name}` : SITE.name);

export const STUDIO_NAME = `${SITE.name} Studio`;
