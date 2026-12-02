import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig(async () => ({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: "./wrangler.jsonc" },
      miniflare: {
        // apps/web/dist só existe após o build; testes usam um fixture
        assets: { directory: "./test/fixtures/assets" },
        // valores falsos, só para teste
        bindings: {
          TEST_MIGRATIONS: await readD1Migrations("./migrations"),
          BETTER_AUTH_SECRET: "test-secret-test-secret-test-secret-0",
          BASE_URL: "http://localhost:8787",
          IP_SALT: "test",
        },
      },
    }),
  ],
  test: { setupFiles: ["./test/setup.ts"] },
}));
