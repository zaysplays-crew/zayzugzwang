declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    GUILD_ID: string;
    DISCORD_PUBLIC_KEY: string;
    CHESS_CONTACT: string;
    TEST_MIGRATIONS: import("@cloudflare/vitest-plugin").D1Migration[];
  }
}
