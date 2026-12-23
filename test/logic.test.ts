import { describe, expect, it } from "vitest";
import {
  BadResponseError,
  isClosed,
  normaliseUsername,
  parseProfile,
  parseStats,
} from "../src/chesscom/parse.ts";
import { summaryEmbed } from "../src/summary.ts";
import { createCode, locationHasCode } from "../src/verification.ts";
import { ALICE, PROFILE, STATS } from "./helpers.ts";

describe("usernames", () => {
  it.each([
    ["Fake_Player", "fake_player"],
    ["  @fake-player ", "fake-player"],
    ["https://www.chess.com/member/Fake_Player?ref=1", "fake_player"],
    ["chess.com/member/fake/", "fake"],
  ])("accepts %s", (input, expected) => expect(normaliseUsername(input)).toBe(expected));

  it.each(["", "a", "two words", "../stats", "naïve", "x".repeat(51), "`code`"])(
    "rejects %j",
    (input) => expect(normaliseUsername(input)).toBeNull(),
  );
});

describe("codes", () => {
  it("are random and easy to read", () => {
    const codes = new Set(Array.from({ length: 200 }, createCode));
    expect(codes.size).toBe(200);
    for (const code of codes) expect(code).toMatch(/^ZAY[2-9A-HJKMNP-Z]{8}$/);
  });

  it("are found despite case, spaces and other text", () => {
    expect(locationHasCode("Pune, zay2345 6789", "ZAY23456789")).toBe(true);
    expect(locationHasCode("ZAY2345678", "ZAY23456789")).toBe(false);
    expect(locationHasCode("", "ZAY23456789")).toBe(false);
  });
});

describe("Chess.com answers", () => {
  it("never keeps the location", () => {
    expect(parseProfile(PROFILE)).toEqual({
      username: "fake_player",
      title: null,
      status: "basic",
      lastOnline: 1_700_000_000,
    });
  });

  it("copes with missing modes and odd shapes", () => {
    expect(parseStats({})).toEqual({});
    expect(parseStats({ chess_blitz: { last: { rating: 900 } }, chess_daily: [] })).toEqual({
      blitz: { rating: 900, best: null, win: 0, loss: 0, draw: 0 },
    });
    expect(() => parseProfile(null)).toThrow(BadResponseError);
    expect(() => parseStats("no")).toThrow(BadResponseError);
  });

  it("recognises closed accounts", () => {
    const withStatus = (status: string): boolean => isClosed(parseProfile({ ...PROFILE, status }));
    expect(withStatus("closed")).toBe(true);
    expect(withStatus("closed:fair_play_violations")).toBe(true);
    expect(withStatus("premium")).toBe(false);
  });
});

describe("summary", () => {
  const profile = parseProfile({ ...PROFILE, title: "GM" });

  it("shows only the modes a player uses", () => {
    const embed = summaryEmbed(ALICE, {
      profile,
      stats: parseStats(STATS),
      fetchedAt: 0,
      stale: false,
    });
    expect(embed.author?.name).toBe("GM fake_player");
    expect(embed.description).toContain("Rapid: 1200** (best 1300)\n5 won · 3 lost · 1 drawn");
    expect(embed.description).not.toContain("Blitz");
    expect(embed.description).not.toContain("couldn't reach");
  });

  it("explains empty and old results", () => {
    const embed = summaryEmbed(ALICE, { profile, stats: {}, fetchedAt: 5000, stale: true });
    expect(embed.description).toContain("No rated games yet");
    expect(embed.description).toContain("<t:5:R>");
  });
});
