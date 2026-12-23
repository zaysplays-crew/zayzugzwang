import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    cloudflareTest(async () => ({
      wrangler: { configPath: "./wrangler.jsonc" },
      miniflare: {
        bindings: {
          TEST_MIGRATIONS: await readD1Migrations("./migrations"),
          DISCORD_PUBLIC_KEY: "00".repeat(32),
          CHESS_CONTACT: "test-contact",
        },
      },
    })),
  ],
  test: {
    // Without pre-bundling, the test Worker gets this package's enums as undefined.
    deps: { optimizer: { ssr: { enabled: true, include: ["discord-api-types/v10"] } } },
  },
});
