import type { APIEmbed } from "discord-api-types/v10";
import type { Summary } from "./chesscom/client.ts";
import { MODES, type Mode } from "./chesscom/parse.ts";

const LABELS: Record<Mode, string> = {
  rapid: "⏱️ Rapid",
  blitz: "⚡ Blitz",
  bullet: "🚀 Bullet",
  daily: "📅 Daily",
};

export function profileUrl(username: string): string {
  return `https://www.chess.com/member/${encodeURIComponent(username)}`;
}

/** One short column, so it reads well on a phone. */
export function summaryEmbed(userId: string, summary: Summary): APIEmbed {
  const { profile, stats } = summary;
  const lines = [`<@${userId}>`];
  for (const mode of MODES) {
    const entry = stats[mode];
    if (!entry) continue;
    const best = entry.best === null ? "" : ` (best ${entry.best})`;
    lines.push(
      `**${LABELS[mode]}: ${entry.rating}**${best}\n${entry.win} won · ${entry.loss} lost · ${entry.draw} drawn`,
    );
  }
  if (lines.length === 1) lines.push("No rated games yet.");
  if (profile.lastOnline !== null) lines.push(`Last online <t:${profile.lastOnline}:R>`);
  if (summary.stale) {
    lines.push(
      `⚠️ I couldn't reach Chess.com, so these numbers are from <t:${Math.floor(summary.fetchedAt / 1000)}:R>.`,
    );
  }
  return {
    author: {
      name: profile.title ? `${profile.title} ${profile.username}` : profile.username,
      url: profileUrl(profile.username),
    },
    description: lines.join("\n\n"),
    color: 0x5b8c3e,
  };
}
