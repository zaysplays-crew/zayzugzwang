import {
  applyD1Migrations,
  createExecutionContext,
  waitOnExecutionContext,
} from "cloudflare:test";
import { env } from "cloudflare:workers";
import { vi } from "vitest";
import { NAMES, type CommandKey } from "../src/commands/names.ts";
import worker from "../src/index.ts";

export { env };

// All players and IDs in the tests are made up.
export const ALICE = "100000000000000001";
export const BOB = "100000000000000002";

export async function resetDb(): Promise<void> {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM links"),
    env.DB.prepare("DELETE FROM pending"),
    env.DB.prepare("DELETE FROM cache"),
    env.DB.prepare("UPDATE api_gate SET lease_until = 0, blocked_until = 0"),
  ]);
}

export async function count(table: "links" | "pending" | "cache"): Promise<number> {
  return (await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<number>("n")) ?? 0;
}

export async function addLink(userId: string, username: string): Promise<void> {
  await env.DB.prepare("INSERT INTO links VALUES (?1, ?2, 1)").bind(userId, username).run();
}

export const PROFILE = {
  username: "Fake_Player",
  status: "basic",
  last_online: 1_700_000_000,
  location: "Nowhere",
};
export const STATS = {
  chess_rapid: {
    last: { rating: 1200 },
    best: { rating: 1300 },
    record: { win: 5, loss: 3, draw: 1 },
  },
};

export interface Sent {
  content: string;
  embeds: { description?: string }[];
  components: unknown[];
  allowed_mentions: unknown;
}

/** Replaces the network: Chess.com calls go to `chess`, Discord edits are recorded. */
export function mockNetwork(chess: (path: string, headers: Headers) => Response | Promise<Response>): {
  chessCalls: string[];
  sent: Sent[];
} {
  const chessCalls: string[] = [];
  const sent: Sent[] = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const { hostname, pathname } = new URL(url);
    if (hostname === "discord.com") {
      sent.push(JSON.parse(String(init?.body)) as Sent);
      return new Response("{}");
    }
    if (hostname !== "api.chess.com") throw new Error(`unexpected request to ${hostname}`);
    const path = pathname.replace("/pub/player/", "");
    chessCalls.push(path);
    return chess(path, new Headers(init?.headers));
  });
  return { chessCalls, sent };
}

/** A Chess.com that knows one player. */
export function onePlayer(profile: object = PROFILE): (path: string) => Response {
  return (path) => Response.json(path.endsWith("/stats") ? STATS : profile);
}

const keys = (await crypto.subtle.generateKey("Ed25519", true, ["sign", "verify"])) as CryptoKeyPair;
const toHex = (buffer: ArrayBuffer): string =>
  [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
const publicKey = toHex((await crypto.subtle.exportKey("raw", keys.publicKey)) as ArrayBuffer);

/** Sends a signed interaction to the Worker and waits for its background work. */
export async function send(payload: object, tamper = false): Promise<Response> {
  const body = JSON.stringify({ application_id: "app", token: "token", ...payload });
  const timestamp = "1700000000";
  const signature = await crypto.subtle.sign(
    "Ed25519",
    keys.privateKey,
    new TextEncoder().encode(timestamp + body),
  );
  const request = new Request<unknown, IncomingRequestCfProperties>("https://bot.example/", {
    method: "POST",
    headers: { "X-Signature-Ed25519": toHex(signature), "X-Signature-Timestamp": timestamp },
    body: tamper ? body.replace("app", "bad") : body,
  });
  const ctx = createExecutionContext();
  const response = await worker.fetch(request, { ...env, DISCORD_PUBLIC_KEY: publicKey }, ctx);
  await waitOnExecutionContext(ctx);
  return response;
}

export function command(
  userId: string,
  key: CommandKey,
  options: { name: string; type: number; value: string }[] = [],
): object {
  return { type: 2, guild_id: env.GUILD_ID, member: { user: { id: userId } }, data: { type: 1, name: NAMES[key], options } };
}

export const linkCommand = (userId: string, username: string): object =>
  command(userId, "link", [{ name: "username", type: 3, value: username }]);

export const pressButton = (userId: string, customId: string): object => ({
  type: 3,
  guild_id: env.GUILD_ID,
  member: { user: { id: userId } },
  data: { component_type: 2, custom_id: customId },
});

export const checkButton = (userId: string): object => pressButton(userId, "link:check");
