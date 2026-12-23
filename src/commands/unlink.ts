import { ButtonStyle, ComponentType } from "discord-api-types/v10";
import { deleteMember, hasMemberData } from "../db.ts";
import { now, type Message, type Reply } from "../discord.ts";
import type { Env } from "../env.ts";
import { slash } from "./names.ts";

export const UNLINK_CONFIRM = "unlink:confirm";
export const UNLINK_CANCEL = "unlink:cancel";

const NOTHING = "You don't have a Chess.com account linked, so there was nothing to delete.";

/** Asks first, because deleting can't be undone. Nothing is removed until the red button is pressed. */
export async function unlink(env: Env, userId: string): Promise<Reply> {
  if (!(await hasMemberData(env.DB, userId))) return now({ content: NOTHING });
  return now({
    content:
      `Disconnect your Chess.com account and delete everything I've saved about you?\n\nYour ratings will stop showing in ${slash("profile")}. You can link again whenever you like.`,
    components: [
      {
        type: ComponentType.ActionRow,
        components: [
          {
            type: ComponentType.Button,
            style: ButtonStyle.Danger,
            label: "Unlink & delete my data",
            custom_id: UNLINK_CONFIRM,
          },
          {
            type: ComponentType.Button,
            style: ButtonStyle.Secondary,
            label: "Cancel",
            custom_id: UNLINK_CANCEL,
          },
        ],
      },
    ],
  });
}

export function confirmUnlink(env: Env, userId: string): Reply {
  return {
    kind: "update",
    work: async (): Promise<Message> => {
      const deleted = await deleteMember(env.DB, userId);
      return {
        content: deleted
          ? "Done. Your account is disconnected and everything I saved about you is deleted."
          : NOTHING,
      };
    },
  };
}

export function cancelUnlink(): Reply {
  return {
    kind: "update",
    work: async (): Promise<Message> => ({ content: "Okay, nothing was changed." }),
  };
}
