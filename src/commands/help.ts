import { now, type Reply } from "../discord.ts";
import { NAMES } from "./names.ts";

export function help(): Reply {
  return now({
    embeds: [
      {
        title: "♟️ Chess bot",
        color: 0x5b8c3e,
        description: [
          "Connect your Chess.com account and compare ratings with friends here.",
          `**/${NAMES.link}** – connect your account\n**/${NAMES.profile}** – see your ratings, or pick a member to see theirs\n**/${NAMES.unlink}** – disconnect and delete everything saved about you`,
          "**What I save:** your Discord ID, your Chess.com username, when you linked, and a copy of your public ratings. Nothing is looked up unless someone asks for it with a command.",
          "Not affiliated with Chess.com.",
        ].join("\n\n"),
      },
    ],
  });
}
