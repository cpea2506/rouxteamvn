import { fileURLToPath } from "node:url";
import js from "@eslint/js";
import stylistic from "@stylistic/eslint-plugin";
import prettier from "eslint-config-prettier/flat";
import svelte from "eslint-plugin-svelte";
import { defineConfig, includeIgnoreFile } from "eslint/config";
import globals from "globals";
import ts from "typescript-eslint";

const padding = stylistic.rules["padding-line-between-statements"];

/** The rule for blank lines, which on its own passes over the scripts of Svelte components. */
const paddingInSvelte = {
    ...padding,
    create(context) {
        const asInProgram = (node) =>
            node.parent?.type === "SvelteScriptElement"
                ? Object.create(node, { parent: { value: { type: "Program" } } })
                : node;

        const checks = padding.create(context);

        const inSvelte = Object.entries(checks).map(([event, check]) => [event, (node) => check(asInProgram(node))]);

        return {
            ...Object.fromEntries(inSvelte),
            SvelteScriptElement: checks.BlockStatement,
            "SvelteScriptElement:exit": checks["BlockStatement:exit"],
        };
    },
};

export default defineConfig(
    includeIgnoreFile(fileURLToPath(new URL(".gitignore", import.meta.url))),
    js.configs.recommended,
    ts.configs.recommendedTypeChecked,
    svelte.configs.recommended,
    prettier,
    svelte.configs.prettier,
    {
        languageOptions: {
            globals: { ...globals.browser, ...globals.node },
            parserOptions: {
                projectService: true,
                tsconfigRootDir: import.meta.dirname,
                extraFileExtensions: [".svelte"],
            },
        },
        linterOptions: { reportUnusedDisableDirectives: "error" },
        plugins: {
            "@stylistic": {
                ...stylistic,
                rules: { ...stylistic.rules, "padding-line-between-statements": paddingInSvelte },
            },
        },
        rules: {
            // Prettier keeps blank lines but never adds them.
            "@stylistic/padding-line-between-statements": [
                "error",
                { blankLine: "always", prev: "*", next: ["return", "multiline-block-like", "multiline-const"] },
                { blankLine: "always", prev: ["const", "let", "multiline-block-like"], next: "*" },
                {
                    blankLine: "any",
                    prev: ["singleline-const", "singleline-let"],
                    next: ["singleline-const", "singleline-let"],
                },
                { blankLine: "any", prev: "case", next: ["case", "default"] },
            ],
            "@stylistic/lines-between-class-members": ["error", "always", { exceptAfterSingleLine: true }],
            eqeqeq: ["error", "always", { null: "ignore" }],
            "@typescript-eslint/consistent-indexed-object-style": "error",
            "@typescript-eslint/consistent-type-definitions": "error",
            "@typescript-eslint/dot-notation": "error",
            "@typescript-eslint/prefer-includes": "error",
            "@typescript-eslint/prefer-optional-chain": "error",
            "@typescript-eslint/prefer-string-starts-ends-with": "error",
            "@typescript-eslint/no-unused-vars": ["error", { ignoreRestSiblings: true }],
            // The local database answers at once but has the same shape as the one on Cloudflare.
            "@typescript-eslint/require-await": "off",
            // Lists are redrawn in place on purpose, so a cube keeps its position when the language changes.
            "svelte/require-each-key": "off",
            // It cannot see that `href` and `linkTo` of the router resolve every address themselves.
            "svelte/no-navigation-without-resolve": "off",
            // Svelte drops a plain space at the end of a block, so it is written as text.
            "svelte/no-useless-mustaches": "off",
        },
    },
    {
        files: ["**/*.svelte", "**/*.svelte.ts"],
        languageOptions: { parserOptions: { parser: ts.parser } },
    },
    {
        // This runs in browsers and on Cloudflare, which have neither Bun nor the modules of Node.
        files: ["src/**"],
        rules: {
            "no-restricted-globals": ["error", "Bun"],
            "no-restricted-imports": ["error", { patterns: ["bun", "bun:*", "node:*"] }],
        },
    },
    {
        // These also run on Cloudflare, so they never reach back into the editor.
        files: ["src/studio/server/**", "src/studio/shared/**"],
        rules: {
            "@typescript-eslint/no-restricted-imports": [
                "error",
                {
                    patterns: [
                        {
                            regex: "^\\.\\./(?!\\.\\./lib/|shared/)",
                            allowTypeImports: true,
                            message: "Only lib and shared may be used here",
                        },
                    ],
                },
            ],
        },
    },
    {
        // ProseMirror types node attributes as `any`, and only svelte-check knows the types of components.
        files: ["src/studio/**", "**/*.svelte"],
        ignores: ["src/studio/server/**", "src/studio/shared/**"],
        rules: {
            "@typescript-eslint/no-unsafe-argument": "off",
            "@typescript-eslint/no-unsafe-assignment": "off",
            "@typescript-eslint/no-unsafe-call": "off",
            "@typescript-eslint/no-unsafe-member-access": "off",
            "@typescript-eslint/no-unsafe-return": "off",
        },
    },
    {
        files: ["**/*.js"],
        extends: [ts.configs.disableTypeChecked],
        languageOptions: { parserOptions: { projectService: false } },
    },
);
