import {
  ApplicationCommandOptionType,
  ApplicationCommandType,
  InteractionResponseType,
  InteractionType,
  type APIInteraction,
  type APIInteractionResponse,
} from "discord-api-types/v10";
import { help } from "./commands/help.ts";
import { CHECK_BUTTON, checkLink, link } from "./commands/link.ts";
import { NAMES, slash } from "./commands/names.ts";
import { profile } from "./commands/profile.ts";
import { cancelUnlink, confirmUnlink, unlink, UNLINK_CANCEL, UNLINK_CONFIRM } from "./commands/unlink.ts";
import { deleteExpiredPending } from "./db.ts";
import { editReply, isFromDiscord, now, toResponse, type Message, type Reply } from "./discord.ts";
import type { Env } from "./env.ts";
import { friendlyError } from "./errors.ts";

/** Logs the kind of error only: messages could contain names or IDs. */
function logError(where: string, error: unknown): void {
  console.error(where, error instanceof Error ? error.name : "unknown error");
}

async function route(env: Env, interaction: APIInteraction): Promise<Reply> {
  const userId = interaction.member?.user.id;
  if (interaction.guild_id !== env.GUILD_ID || !userId) {
    return now({ content: "I only work inside the Zaysplays server." });
  }
  await deleteExpiredPending(env.DB, Date.now());

  if (interaction.type === InteractionType.MessageComponent) {
    const button = interaction.data.custom_id;
    if (button === CHECK_BUTTON) return checkLink(env, userId);
    if (button === UNLINK_CONFIRM) return confirmUnlink(env, userId);
    if (button === UNLINK_CANCEL) return cancelUnlink();
  } else if (
    interaction.type === InteractionType.ApplicationCommand &&
    interaction.data.type === ApplicationCommandType.ChatInput
  ) {
    const { name, options = [] } = interaction.data;
    switch (name) {
      case NAMES.help:
        return help();
      case NAMES.unlink:
        return unlink(env, userId);
      case NAMES.link: {
        const option = options.find((o) => o.name === "username");
        const value = option?.type === ApplicationCommandOptionType.String ? option.value : "";
        return link(env, userId, value);
      }
      case NAMES.profile: {
        const option = options.find((o) => o.name === "member");
        const target = option?.type === ApplicationCommandOptionType.User ? option.value : userId;
        return profile(env, userId, target);
      }
    }
  }
  return now({ content: `I don't know that command. Try ${slash("help")}.` });
}

async function finish(
  interaction: APIInteraction,
  work: () => Promise<Message>,
): Promise<void> {
  let message: Message;
  try {
    message = await work();
  } catch (error) {
    logError("command failed:", error);
    message = { content: friendlyError(error) };
  }
  try {
    await editReply(interaction.application_id, interaction.token, message);
  } catch (error) {
    logError("reply failed:", error);
  }
}

export default {
  async fetch(request, env, ctx): Promise<Response> {
    if (request.method !== "POST") return new Response("Chess bot is running.");
    const body = await request.text();
    if (!(await isFromDiscord(request, body, env.DISCORD_PUBLIC_KEY))) {
      return new Response("Bad signature", { status: 401 });
    }
    // The signature proves Discord wrote this, so its documented shape can be trusted.
    const interaction = JSON.parse(body) as APIInteraction;
    if (interaction.type === InteractionType.Ping) {
      return Response.json({ type: InteractionResponseType.Pong } satisfies APIInteractionResponse);
    }

    let reply: Reply;
    try {
      reply = await route(env, interaction);
    } catch (error) {
      logError("routing failed:", error);
      reply = now({ content: "Something went wrong on my side. Please try again in a minute." });
    }
    if (reply.kind !== "now") ctx.waitUntil(finish(interaction, reply.work));
    return Response.json(toResponse(reply));
  },
} satisfies ExportedHandler<Env>;
