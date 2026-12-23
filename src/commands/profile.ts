import { getSummary } from "../chesscom/client.ts";
import { isClosed } from "../chesscom/parse.ts";
import { getLinkedUsername } from "../db.ts";
import { now, type Reply } from "../discord.ts";
import type { Env } from "../env.ts";
import { summaryEmbed } from "../summary.ts";
import { slash } from "./names.ts";

export async function profile(env: Env, userId: string, targetId: string): Promise<Reply> {
  const username = await getLinkedUsername(env.DB, targetId);
  if (!username) {
    return now({
      content:
        targetId === userId
          ? `You haven't linked a Chess.com account yet. Use ${slash("link")} to get started.`
          : `<@${targetId}> hasn't linked a Chess.com account yet. They can do it with ${slash("link")}.`,
    });
  }
  return {
    kind: "later",
    isPrivate: false,
    work: async () => {
      const summary = await getSummary(env, username);
      if (isClosed(summary.profile)) {
        return { content: `<@${targetId}>'s Chess.com account is closed, so there's nothing to show.` };
      }
      return { embeds: [summaryEmbed(targetId, summary)] };
    },
  };
}
