import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FRESH_MS, getSummary, NotFoundError, UnavailableError } from "../src/chesscom/client.ts";
import { BusyError, withGate } from "../src/chesscom/gate.ts";
import { addLink, ALICE, count, env, mockNetwork, onePlayer, PROFILE, resetDb, STATS } from "./helpers.ts";

const NAME = "fake_player";

beforeEach(async () => {
  await resetDb();
  await addLink(ALICE, NAME);
});
afterEach(() => void vi.unstubAllGlobals());

async function ageCache(): Promise<void> {
  await env.DB.prepare("UPDATE cache SET fetched_at = fetched_at - ?1").bind(FRESH_MS + 1).run();
}

describe("getSummary", () => {
  it("identifies itself, then answers from the cache", async () => {
    const agents: (string | null)[] = [];
    const { chessCalls } = mockNetwork((path, headers) => {
      agents.push(headers.get("User-Agent"));
      return onePlayer()(path);
    });
    await getSummary(env, NAME);
    const second = await getSummary(env, NAME);
    expect(chessCalls).toEqual([NAME, `${NAME}/stats`]);
    expect(agents[0]).toContain("test-contact");
    expect(second.stats.rapid?.rating).toBe(1200);
  });

  it("reuses saved data when Chess.com says 304", async () => {
    const tags: (string | null)[] = [];
    mockNetwork((path, headers) => {
      const tag = headers.get("If-None-Match");
      tags.push(tag);
      if (tag) return new Response(null, { status: 304 });
      return Response.json(path.endsWith("/stats") ? STATS : PROFILE, { headers: { ETag: `"${path}"` } });
    });
    await getSummary(env, NAME);
    await ageCache();
    const summary = await getSummary(env, NAME);
    expect(tags.slice(2)).toEqual([`"${NAME}"`, `"${NAME}/stats"`]);
    expect(summary.stale).toBe(false);
    expect(Date.now() - summary.fetchedAt).toBeLessThan(60_000);
  });

  it("shows old numbers during an outage", async () => {
    mockNetwork(onePlayer());
    await getSummary(env, NAME);
    await ageCache();
    mockNetwork(() => new Response("oops", { status: 503 }));
    expect((await getSummary(env, NAME)).stale).toBe(true);
  });

  it.each([404, 410])("reports a missing player on %i even with saved data", async (status) => {
    mockNetwork(onePlayer());
    await getSummary(env, NAME);
    await ageCache();
    mockNetwork(() => new Response("", { status }));
    await expect(getSummary(env, NAME)).rejects.toThrow(NotFoundError);
  });

  it("turns timeouts into a friendly kind of error", async () => {
    mockNetwork(() => Promise.reject(new DOMException("slow", "TimeoutError")));
    await expect(getSummary(env, NAME)).rejects.toThrow(UnavailableError);
  });

  it("stops everyone from calling after a 429", async () => {
    const { chessCalls } = mockNetwork(
      () => new Response("", { status: 429, headers: { "Retry-After": "120" } }),
    );
    await expect(getSummary(env, NAME)).rejects.toThrow(BusyError);
    await expect(getSummary(env, NAME)).rejects.toThrow(BusyError);
    expect(chessCalls).toHaveLength(1);
    const until = await env.DB.prepare("SELECT blocked_until AS b FROM api_gate").first<number>("b");
    expect((until ?? 0) - Date.now()).toBeGreaterThan(100_000);
  });

  it("saves nothing if the member unlinks during the lookup", async () => {
    mockNetwork(async (path) => {
      await env.DB.prepare("DELETE FROM links").run();
      return onePlayer()(path);
    });
    await getSummary(env, NAME);
    expect(await count("cache")).toBe(0);
  });
});

describe("gate", () => {
  it("lets only one caller through at a time", async () => {
    let active = 0;
    let most = 0;
    const job = (): Promise<void> =>
      withGate(env.DB, async () => {
        most = Math.max(most, ++active);
        await new Promise((resolve) => setTimeout(resolve, 20));
        active--;
      });
    await Promise.all([job(), job(), job()]);
    expect(most).toBe(1);
  });

  it("opens again after a failure", async () => {
    await expect(withGate(env.DB, () => Promise.reject(new Error("x")))).rejects.toThrow("x");
    await expect(withGate(env.DB, async () => "ok")).resolves.toBe("ok");
  });
});
