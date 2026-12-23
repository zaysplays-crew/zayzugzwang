export interface Profile {
  username: string;
  title: string | null;
  status: string;
  lastOnline: number | null;
}

export const MODES = ["rapid", "blitz", "bullet", "daily"] as const;
export type Mode = (typeof MODES)[number];

export interface ModeStats {
  rating: number;
  best: number | null;
  win: number;
  loss: number;
  draw: number;
}

export type Stats = Partial<Record<Mode, ModeStats>>;

/** Chess.com answered with something we don't understand. */
export class BadResponseError extends Error {
  override name = "BadResponseError";
}

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * Accepts a username, @username or a profile link, and returns it in lower case.
 * Chess.com's exact length rule is unconfirmed, so the limits here are loose.
 */
export function normaliseUsername(input: string): string | null {
  const name = input
    .trim()
    .replace(/^(https?:\/\/)?(www\.)?chess\.com\/member\//i, "")
    .replace(/[/?#].*$/, "")
    .replace(/^@/, "");
  return /^[a-z0-9_-]{2,50}$/i.test(name) ? name.toLowerCase() : null;
}

export function parseProfile(value: unknown): Profile {
  if (!isObject(value) || typeof value.username !== "string") throw new BadResponseError();
  return {
    username: value.username.toLowerCase(),
    title: typeof value.title === "string" ? value.title : null,
    status: typeof value.status === "string" ? value.status : "unknown",
    lastOnline: asNumber(value.last_online),
  };
}

/** Read only while proving ownership, and never stored. */
export function parseLocation(value: unknown): string {
  return isObject(value) && typeof value.location === "string" ? value.location : "";
}

export function parseStats(value: unknown): Stats {
  if (!isObject(value)) throw new BadResponseError();
  const stats: Stats = {};
  for (const mode of MODES) {
    const raw = value[`chess_${mode}`];
    if (!isObject(raw) || !isObject(raw.last)) continue;
    const rating = asNumber(raw.last.rating);
    if (rating === null) continue;
    const record = isObject(raw.record) ? raw.record : {};
    stats[mode] = {
      rating,
      best: isObject(raw.best) ? asNumber(raw.best.rating) : null,
      win: asNumber(record.win) ?? 0,
      loss: asNumber(record.loss) ?? 0,
      draw: asNumber(record.draw) ?? 0,
    };
  }
  return stats;
}

export function isClosed(profile: Profile): boolean {
  return profile.status === "closed" || profile.status.startsWith("closed:");
}
