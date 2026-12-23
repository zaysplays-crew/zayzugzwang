import type { Env } from "../env.ts";
import { blockGate, BusyError, withGate } from "./gate.ts";
import {
  BadResponseError,
  parseLocation,
  parseProfile,
  parseStats,
  type Profile,
  type Stats,
} from "./parse.ts";

const BASE = "https://api.chess.com/pub/player/";
const TIMEOUT_MS = 7_000;
export const FRESH_MS = 10 * 60_000;

/** No such player. */
export class NotFoundError extends Error {
  override name = "NotFoundError";
}

/** Chess.com is down, slow or refusing us. */
export class UnavailableError extends Error {
  override name = "UnavailableError";
}

export interface Summary {
  profile: Profile;
  stats: Stats;
  /** When the oldest part was fetched (ms). */
  fetchedAt: number;
  /** True when Chess.com couldn't be reached and these are saved numbers. */
  stale: boolean;
}

interface CacheRow {
  body: string;
  etag: string | null;
  fetched_at: number;
}

type Answer = { changed: false } | { changed: true; json: unknown; etag: string | null; seen: string };

/** Must only be called while holding the gate. */
async function request(env: Env, path: string, etag: string | null): Promise<Answer> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    "User-Agent": `discord-chess-bot/0.1 (contact: Chess.com user ${env.CHESS_CONTACT})`,
  };
  if (etag) headers["If-None-Match"] = etag;

  let response: Response;
  try {
    response = await fetch(BASE + path, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new UnavailableError("no answer");
  }
  if (response.status === 304) return { changed: false };
  if (response.ok) {
    try {
      const h = response.headers;
      // Cache details only: no names, codes or IDs.
      const seen = `cache=${h.get("cf-cache-status") ?? "?"} age=${h.get("age") ?? "-"} modified=${h.get("last-modified") ?? "-"}`;
      return { changed: true, json: await response.json(), etag: h.get("ETag"), seen };
    } catch {
      throw new BadResponseError();
    }
  }
  await response.body?.cancel();
  if (response.status === 404 || response.status === 410) throw new NotFoundError();
  if (response.status === 429) {
    const seconds = Number(response.headers.get("Retry-After"));
    const wait = Number.isFinite(seconds) ? Math.min(Math.max(seconds, 60), 3600) : 60;
    await blockGate(env.DB, Date.now() + wait * 1000);
    throw new BusyError();
  }
  throw new UnavailableError(`status ${response.status}`);
}

/**
 * Checks that a player exists, using the ratings address. The profile address is
 * left alone on purpose: Chess.com keeps copies of it for hours, so fetching it
 * before the member has saved their code would store an old copy without the code.
 */
export async function checkPlayerExists(env: Env, username: string): Promise<void> {
  await withGate(env.DB, async () => {
    await request(env, `${encodeURIComponent(username)}/stats`, null);
  });
}

/** Fetches a profile for the linking flow. Nothing is stored. */
export async function fetchForLinking(
  env: Env,
  username: string,
): Promise<{ profile: Profile; location: string }> {
  const answer = await withGate(env.DB, () => request(env, encodeURIComponent(username), null));
  if (!answer.changed) throw new BadResponseError();
  console.log("ownership check:", answer.seen);
  return { profile: parseProfile(answer.json), location: parseLocation(answer.json) };
}

function readCache(db: D1Database, username: string, endpoint: string): Promise<CacheRow | null> {
  return db
    .prepare("SELECT body, etag, fetched_at FROM cache WHERE chess_username = ?1 AND endpoint = ?2")
    .bind(username, endpoint)
    .first<CacheRow>();
}

/** Saves only while the account is still linked, so /unlink can't be undone by a slow lookup. */
async function writeCache(
  db: D1Database,
  username: string,
  endpoint: string,
  row: CacheRow,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO cache (chess_username, endpoint, body, etag, fetched_at)
       SELECT ?1, ?2, ?3, ?4, ?5 WHERE EXISTS (SELECT 1 FROM links WHERE chess_username = ?1)
       ON CONFLICT (chess_username, endpoint)
       DO UPDATE SET body = excluded.body, etag = excluded.etag, fetched_at = excluded.fetched_at`,
    )
    .bind(username, endpoint, row.body, row.etag, row.fetched_at)
    .run();
}

async function refresh<T>(
  env: Env,
  username: string,
  endpoint: string,
  saved: CacheRow | null,
  parse: (json: unknown) => T,
): Promise<CacheRow> {
  const path = encodeURIComponent(username) + (endpoint === "stats" ? "/stats" : "");
  const answer = await request(env, path, saved?.etag ?? null);
  let row: CacheRow;
  if (answer.changed) {
    row = {
      body: JSON.stringify(parse(answer.json)),
      etag: answer.etag,
      fetched_at: Date.now(),
    };
  } else {
    if (!saved) throw new BadResponseError();
    row = { ...saved, fetched_at: Date.now() };
  }
  await writeCache(env.DB, username, endpoint, row);
  return row;
}

function toSummary(profile: CacheRow, stats: CacheRow, stale: boolean): Summary {
  return {
    // Both bodies were written by refresh() from parsed values.
    profile: JSON.parse(profile.body) as Profile,
    stats: JSON.parse(stats.body) as Stats,
    fetchedAt: Math.min(profile.fetched_at, stats.fetched_at),
    stale,
  };
}

/** Profile and ratings for a linked account, from the cache when recent enough. */
export async function getSummary(env: Env, username: string): Promise<Summary> {
  const profile = await readCache(env.DB, username, "profile");
  const stats = await readCache(env.DB, username, "stats");
  const isFresh = (row: CacheRow | null): row is CacheRow =>
    row !== null && Date.now() - row.fetched_at < FRESH_MS;
  if (isFresh(profile) && isFresh(stats)) return toSummary(profile, stats, false);
  try {
    return await withGate(env.DB, async () => {
      const newProfile = await refresh(env, username, "profile", profile, parseProfile);
      const newStats = await refresh(env, username, "stats", stats, parseStats);
      return toSummary(newProfile, newStats, false);
    });
  } catch (error) {
    if (error instanceof NotFoundError || !profile || !stats) throw error;
    return toSummary(profile, stats, true);
  }
}
