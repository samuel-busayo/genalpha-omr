import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
    resolve: {
        alias: {
            "@": path.resolve(__dirname, "."),
            "@repo/omr-core": path.resolve(__dirname, "../../packages/omr-core/src/index.ts"),
        },
    },
    test: {
        environment: "node",
    },
});

