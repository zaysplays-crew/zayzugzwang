import { deleteMember } from "../db.ts";
import { now, type Reply } from "../discord.ts";
import type { Env } from "../env.ts";

export async function unlink(env: Env, userId: string): Promise<Reply> {
  const deleted = await deleteMember(env.DB, userId);
  return now({
    content: deleted
      ? "Done. Your account is disconnected and everything I saved about you is deleted."
      : "You don't have a Chess.com account linked, so there was nothing to delete.",
  });
}
