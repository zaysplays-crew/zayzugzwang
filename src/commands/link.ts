import { ButtonStyle, ComponentType } from "discord-api-types/v10";
import { checkPlayerExists, fetchForLinking } from "../chesscom/client.ts";
import { isClosed, normaliseUsername } from "../chesscom/parse.ts";
import {
  completeLink,
  getLinkedUsername,
  getPending,
  markChecked,
  savePending,
  type Pending,
} from "../db.ts";
import { now, type Message, type Reply } from "../discord.ts";
import { slash } from "./names.ts";
import type { Env } from "../env.ts";
import { friendlyError } from "../errors.ts";
import {
  CHECK_COOLDOWN_MS,
  CODE_LIFETIME_MS,
  createCode,
  locationHasCode,
} from "../verification.ts";

export const CHECK_BUTTON = "link:check";

type CodeInfo = Pick<Pending, "chess_username" | "code" | "expires_at">;

function instructions(pending: CodeInfo, note?: string): Message {
  const lines = [
    `Let's check that **\`${pending.chess_username}\`** is yours.`,
    `1. On Chess.com, open your profile settings.\n2. Put this code in the **Location** box and save:\n\`\`\`${pending.code}\`\`\`3. Wait about a minute after saving, then come back and tap **Check now**. Tapping too early can make the wait longer.`,
    `Chess.com keeps copies of profiles, so it can take a few minutes, a few hours, or up to a day to show the change. You don't have to wait here: close Discord and tap **Check now** later. Your code works until <t:${Math.floor(pending.expires_at / 1000)}:f>. If this message disappears, run ${slash("link")} again to get the same code back.`,
  ];
  if (note) lines.push(note);
  return {
    content: lines.join("\n\n"),
    components: [
      {
        type: ComponentType.ActionRow,
        components: [
          {
            type: ComponentType.Button,
            style: ButtonStyle.Success,
            label: "Check now",
            custom_id: CHECK_BUTTON,
          },
        ],
      },
    ],
  };
}

export async function link(env: Env, userId: string, input: string): Promise<Reply> {
  const username = normaliseUsername(input);
  if (!username) {
    return now({
      content:
        "That doesn't look like a Chess.com username. They only use letters, numbers, `-` and `_`.",
    });
  }
  if ((await getLinkedUsername(env.DB, userId)) === username) {
    return now({ content: `You're already linked to \`${username}\`. Try ${slash("profile")}.` });
  }
  const existing = await getPending(env.DB, userId, Date.now());
  if (existing?.chess_username === username) return now(instructions(existing));

  return {
    kind: "later",
    isPrivate: true,
    work: async () => {
      await checkPlayerExists(env, username);
      const code = createCode();
      const expiresAt = Date.now() + CODE_LIFETIME_MS;
      await savePending(env.DB, userId, username, code, expiresAt);
      return instructions({ chess_username: username, code, expires_at: expiresAt });
    },
  };
}

export function checkLink(env: Env, userId: string): Reply {
  return { kind: "update", work: () => check(env, userId) };
}

async function check(env: Env, userId: string): Promise<Message> {
  const time = Date.now();
  const pending = await getPending(env.DB, userId, time);
  if (!pending) {
    return { content: `That code is no longer active. Run ${slash("link")} to start again.` };
  }
  if (time - pending.last_checked_at < CHECK_COOLDOWN_MS) {
    return instructions(pending, "I only just checked. Give it a little longer, then try again.");
  }
  await markChecked(env.DB, userId, time);

  let found: Awaited<ReturnType<typeof fetchForLinking>>;
  try {
    found = await fetchForLinking(env, pending.chess_username);
  } catch (error) {
    return instructions(pending, `⚠️ ${friendlyError(error)}`);
  }
  if (isClosed(found.profile)) {
    return { content: "That Chess.com account is closed, so it can't be linked." };
  }
  if (!locationHasCode(found.location, pending.code)) {
    return instructions(
      pending,
      `Last checked <t:${Math.floor(time / 1000)}:T>: I can't see the code yet. If you've saved it, Chess.com may still be updating.`,
    );
  }
  if (!(await completeLink(env.DB, userId, pending, Date.now()))) {
    return { content: `That code is no longer active. Run ${slash("link")} to start again.` };
  }
  return {
    content: `✅ You're linked to \`${pending.chess_username}\`! You can change your Location back now. Try ${slash("profile")} to see your ratings.`,
  };
}
