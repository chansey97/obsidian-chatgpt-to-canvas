import { defineConfig, globalIgnores } from "eslint/config";
import obsidianmd from "eslint-plugin-obsidianmd";

export default defineConfig([
    globalIgnores([
        "dist/", "main.js", "output*/",
        "examples/", "references/", "samples*/",
        "src/cli.ts", "test/",
    ]),
    ...obsidianmd.configs.recommended,
    {
        files: ["src/**/*.ts"],
        languageOptions: {
            parserOptions: {
                // The plugin tsconfig includes the desktop entry, its UI, and the shared core.
                project: "./tsconfig.plugin.json",
                tsconfigRootDir: import.meta.dirname,
            },
        },
    },
]);
