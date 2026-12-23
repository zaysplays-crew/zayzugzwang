import { COMMANDS } from "../src/commands/definitions.ts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addLink, ALICE, BOB, checkButton, command, count, env, linkCommand, mockNetwork, onePlayer,
  PROFILE, pressButton, resetDb, send, type Sent,
} from "./helpers.ts";

const NAME = "fake_player";

interface Reply {
  type: number;
  data?: {
    content?: string;
    flags?: number;
    embeds?: { description?: string }[];
    components?: { components: { custom_id: string; style: number }[] }[];
  };
}

async function reply(payload: object): Promise<Reply> {
  return (await send(payload)).json<Reply>();
}

beforeEach(resetDb);
afterEach(() => void vi.unstubAllGlobals());

async function codeFor(userId: string): Promise<string> {
  const code = await env.DB.prepare("SELECT code FROM pending WHERE discord_user_id = ?1")
    .bind(userId)
    .first<string>("code");
  if (!code) throw new Error("no pending code");
  return code;
}

/** Runs the whole flow for a member who really owns the account. */
async function linkFully(userId: string, name = NAME): Promise<Sent | undefined> {
  mockNetwork(onePlayer({ ...PROFILE, username: name }));
  await send(linkCommand(userId, name));
  const location = await codeFor(userId);
  const { sent } = mockNetwork(onePlayer({ ...PROFILE, username: name, location }));
  await send(checkButton(userId));
  return sent[0];
}

const owner = (): Promise<string | null> =>
  env.DB.prepare("SELECT discord_user_id AS u FROM links WHERE chess_username = ?1")
    .bind(NAME)
    .first<string>("u");

describe("requests", () => {
  it("answers Discord's ping", async () => {
    expect(await reply({ type: 1 })).toEqual({ type: 1 });
  });

  it("rejects forged and unsigned requests", async () => {
    expect((await send({ type: 1 }, true)).status).toBe(401);
  });

  it("only works in the home server", async () => {
    const answer = await reply({ ...command(ALICE, "help"), guild_id: "1" });
    expect(answer.data?.content).toContain("only work inside");
  });

  it("says it isn't official in /help", async () => {
    const answer = await reply(command(ALICE, "help"));
    expect(answer.data?.embeds?.[0]?.description).toContain("Not affiliated with Chess.com");
  });
});

describe("command names", () => {
  it("follow Discord's rules and start with zz-", () => {
    for (const { name } of COMMANDS) expect(name).toMatch(/^zz-[a-z0-9-]{1,28}$/);
  });

  it("are all handled", async () => {
    for (const { name } of COMMANDS) {
      const answer = await reply({ ...command(ALICE, "help"), data: { type: 1, name, options: [] } });
      expect(answer.data?.content ?? "").not.toContain("don't know that command");
    }
  });

  it("are not handled under their old names", async () => {
    const answer = await reply({ ...command(ALICE, "help"), data: { type: 1, name: "link", options: [] } });
    expect(answer.data?.content).toContain("don't know that command");
  });
});

describe("/link", () => {
  it("links after the code shows up", async () => {
    const done = await linkFully(ALICE);
    expect(done?.content).toContain("You're linked");
    expect(done?.components).toEqual([]);
    expect(await owner()).toBe(ALICE);
    expect(await count("pending")).toBe(0);
  });

  it("replies privately and saves no Chess.com data before proof", async () => {
    const { sent } = mockNetwork(onePlayer());
    expect((await reply(linkCommand(ALICE, NAME))).data?.flags).toBe(64);
    expect(sent[0]?.content).toContain(await codeFor(ALICE));
    expect(await count("links")).toBe(0);
    expect(await count("cache")).toBe(0);
  });

  it("keeps the code when it isn't visible yet, and limits quick retries", async () => {
    const { chessCalls, sent } = mockNetwork(onePlayer());
    await send(linkCommand(ALICE, NAME));
    const code = await codeFor(ALICE);
    await send(checkButton(ALICE));
    await send(checkButton(ALICE));
    expect(sent[1]?.content).toContain("can't see the code yet");
    expect(sent[2]?.content).toContain("only just checked");
    expect(chessCalls).toHaveLength(2);
    const again = await reply(linkCommand(ALICE, NAME));
    expect(again.data?.content).toContain(code);
    expect(await count("links")).toBe(0);
  });

  it("refuses an expired code", async () => {
    mockNetwork(onePlayer());
    await send(linkCommand(ALICE, NAME));
    const location = await codeFor(ALICE);
    await env.DB.prepare("UPDATE pending SET expires_at = 1").run();
    const { sent } = mockNetwork(onePlayer({ ...PROFILE, location }));
    await send(checkButton(ALICE));
    expect(sent[0]?.content).toContain("no longer active");
    expect(await count("links")).toBe(0);
    expect(await count("pending")).toBe(0);
  });

  it("doesn't accept another member's code", async () => {
    mockNetwork(onePlayer());
    await send(linkCommand(ALICE, NAME));
    await send(linkCommand(BOB, NAME));
    mockNetwork(onePlayer({ ...PROFILE, location: await codeFor(ALICE) }));
    await send(checkButton(BOB));
    expect(await count("links")).toBe(0);
  });

  it("moves the account to whoever proves it last", async () => {
    await linkFully(BOB);
    mockNetwork(onePlayer());
    await send(linkCommand(ALICE, NAME));
    expect(await owner()).toBe(BOB);
    await linkFully(ALICE);
    expect(await owner()).toBe(ALICE);
    expect(await count("links")).toBe(1);
  });

  it("replaces a member's old account and its saved data", async () => {
    await linkFully(ALICE, "old_name");
    mockNetwork(onePlayer());
    await send(command(ALICE, "profile"));
    expect(await count("cache")).toBe(2);
    await linkFully(ALICE);
    expect(await owner()).toBe(ALICE);
    expect(await count("links")).toBe(1);
    expect(await count("cache")).toBe(0);
  });

  it("doesn't link if the member runs /unlink during the check", async () => {
    mockNetwork(onePlayer());
    await send(linkCommand(ALICE, NAME));
    const location = await codeFor(ALICE);
    mockNetwork(async () => {
      await send(pressButton(ALICE, "unlink:confirm"));
      return Response.json({ ...PROFILE, location });
    });
    await send(checkButton(ALICE));
    expect(await count("links")).toBe(0);
  });

  it("explains bad names, unknown players and closed accounts", async () => {
    expect((await reply(linkCommand(ALICE, "two words"))).data?.content).toContain("doesn't look like");
    const missing = mockNetwork(() => new Response("", { status: 404 }));
    await send(linkCommand(ALICE, NAME));
    expect(missing.sent[0]?.content).toContain("couldn't find that player");
  });

  it("refuses a closed account when checking, even with the right code", async () => {
    mockNetwork(onePlayer());
    await send(linkCommand(ALICE, NAME));
    const location = await codeFor(ALICE);
    const { sent } = mockNetwork(onePlayer({ ...PROFILE, status: "closed", location }));
    await send(checkButton(ALICE));
    expect(sent[0]?.content).toContain("closed");
    expect(await count("links")).toBe(0);
  });

  it("leaves the profile address alone until the member has had time to save the code", async () => {
    const { chessCalls } = mockNetwork(onePlayer());
    await send(linkCommand(ALICE, NAME));
    expect(chessCalls).toEqual([`${NAME}/stats`]);
  });
});

describe("/profile", () => {
  it("shows a linked member publicly, without pinging", async () => {
    await addLink(BOB, NAME);
    const { sent } = mockNetwork(onePlayer());
    const answer = await reply(command(ALICE, "profile", [{ name: "member", type: 6, value: BOB }]));
    expect(answer).toEqual({ type: 5, data: {} });
    expect(sent[0]?.embeds[0]?.description).toContain("Rapid: 1200");
    expect(sent[0]?.allowed_mentions).toEqual({ parse: [] });
  });

  it("never calls Chess.com for someone who isn't linked", async () => {
    const { chessCalls } = mockNetwork(onePlayer());
    const answer = await reply(command(ALICE, "profile", [{ name: "member", type: 6, value: BOB }]));
    expect(answer.data?.content).toContain("hasn't linked");
    expect(answer.data?.flags).toBe(64);
    expect(chessCalls).toEqual([]);
  });

  it("stays friendly during an outage", async () => {
    await addLink(ALICE, NAME);
    const { sent } = mockNetwork(() => new Response("", { status: 500 }));
    await send(command(ALICE, "profile"));
    expect(sent[0]?.content).toContain("try again in a few minutes");
  });
});

describe("/unlink", () => {
  const counts = async (): Promise<number[]> => [
    await count("links"),
    await count("cache"),
    await count("pending"),
  ];

  async function setUp(): Promise<ReturnType<typeof mockNetwork>> {
    await addLink(BOB, "someone_else");
    await linkFully(ALICE);
    const network = mockNetwork(onePlayer());
    await send(command(ALICE, "profile"));
    await send(linkCommand(ALICE, "third_name"));
    expect(await counts()).toEqual([2, 2, 1]);
    return network;
  }

  it("asks first, with a red button and a grey one, and deletes nothing yet", async () => {
    await setUp();
    const ask = await reply(command(ALICE, "unlink"));
    const buttons = ask.data?.components?.[0]?.components;
    expect(ask.data?.flags).toBe(64);
    expect(buttons?.map((b) => [b.custom_id, b.style])).toEqual([
      ["unlink:confirm", 4],
      ["unlink:cancel", 2],
    ]);
    expect(await counts()).toEqual([2, 2, 1]);
  });

  it("changes nothing when cancelled", async () => {
    const { sent } = await setUp();
    await send(pressButton(ALICE, "unlink:cancel"));
    expect(sent.at(-1)?.content).toContain("nothing was changed");
    expect(sent.at(-1)?.components).toEqual([]);
    expect(await counts()).toEqual([2, 2, 1]);
  });

  it("deletes everything about the member, and nothing else, once confirmed", async () => {
    const { sent } = await setUp();
    await send(pressButton(ALICE, "unlink:confirm"));
    expect(sent.at(-1)?.content).toContain("deleted");
    expect(sent.at(-1)?.components).toEqual([]);
    expect(await counts()).toEqual([1, 0, 0]);
    await send(pressButton(ALICE, "unlink:confirm"));
    expect(sent.at(-1)?.content).toContain("nothing to delete");
  });

  it("doesn't ask when nothing is stored", async () => {
    const answer = await reply(command(ALICE, "unlink"));
    expect(answer.data?.content).toContain("nothing to delete");
    expect(answer.data?.components).toBeUndefined();
  });

  it("asks even when the member only has an unfinished link", async () => {
    mockNetwork(onePlayer());
    await send(linkCommand(ALICE, NAME));
    expect((await reply(command(ALICE, "unlink"))).data?.components).toHaveLength(1);
  });
});
