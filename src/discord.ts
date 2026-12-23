import {
  InteractionResponseType,
  MessageFlags,
  type APIEmbed,
  type APIInteractionResponse,
  type APIMessageTopLevelComponent,
} from "discord-api-types/v10";

export interface Message {
  content?: string;
  embeds?: APIEmbed[];
  components?: APIMessageTopLevelComponent[];
}

/** What a command wants to do: answer now, or show "thinking" and answer shortly. */
export type Reply =
  | { kind: "now"; message: Message; isPrivate: boolean }
  | { kind: "later"; work: () => Promise<Message>; isPrivate: boolean }
  /** Edits the message whose button was pressed. */
  | { kind: "update"; work: () => Promise<Message> };

export function now(message: Message, isPrivate = true): Reply {
  return { kind: "now", message, isPrivate };
}

export function toResponse(reply: Reply): APIInteractionResponse {
  if (reply.kind === "update") return { type: InteractionResponseType.DeferredMessageUpdate };
  const flags = reply.isPrivate ? { flags: MessageFlags.Ephemeral } : {};
  if (reply.kind === "later") {
    return { type: InteractionResponseType.DeferredChannelMessageWithSource, data: flags };
  }
  return {
    type: InteractionResponseType.ChannelMessageWithSource,
    data: { ...reply.message, ...flags, allowed_mentions: { parse: [] } },
  };
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> | null {
  if (hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) return null;
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

/** Checks that a request really came from Discord. */
export async function isFromDiscord(
  request: Request,
  body: string,
  publicKey: string,
): Promise<boolean> {
  const signature = hexToBytes(request.headers.get("X-Signature-Ed25519") ?? "");
  const timestamp = request.headers.get("X-Signature-Timestamp");
  const keyBytes = hexToBytes(publicKey);
  if (signature?.length !== 64 || !timestamp || keyBytes?.length !== 32) return false;
  const key = await crypto.subtle.importKey("raw", keyBytes, "Ed25519", false, ["verify"]);
  return crypto.subtle.verify("Ed25519", key, signature, new TextEncoder().encode(timestamp + body));
}

/** Fills in a deferred reply. The interaction token is enough, so no bot token is needed. */
export async function editReply(
  applicationId: string,
  token: string,
  message: Message,
): Promise<void> {
  const response = await fetch(
    `https://discord.com/api/v10/webhooks/${applicationId}/${token}/messages/@original`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      // Empty defaults clear whatever the message showed before.
      body: JSON.stringify({
        content: "",
        embeds: [],
        components: [],
        ...message,
        allowed_mentions: { parse: [] },
      }),
    },
  );
  await response.body?.cancel();
  if (!response.ok) throw new Error(`Discord answered ${response.status}`);
}
