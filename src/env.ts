import { defineEnvVars } from "@sveltejs/kit/env";

export const variables = defineEnvVars({
    SITE_URL: {
        public: true,
        static: true,
        schema: (value) => value || "http://localhost:4173/",
        description: "Address of the site, which is the only one that counts its visits",
    },
    STUDIO_URL: {
        public: true,
        static: true,
        schema: (value) => value || "http://localhost:3100/",
        description: "Address of Studio, which takes the reports of readers and counts the opened pages",
    },
});
