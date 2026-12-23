// Registers the slash commands in one server only. Run with: npm run register
import { COMMANDS } from "../src/commands/definitions.ts";

const {
  DISCORD_APPLICATION_ID: app,
  DISCORD_BOT_TOKEN: token,
  GUILD_ID: guild,
} = process.env;
if (!app || !token || !guild) {
  console.error("Fill in DISCORD_APPLICATION_ID, DISCORD_BOT_TOKEN and GUILD_ID in .dev.vars.");
  process.exit(1);
}
const response = await fetch(
  `https://discord.com/api/v10/applications/${app}/guilds/${guild}/commands`,
  {
    method: "PUT",
    headers: { Authorization: `Bot ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(COMMANDS),
  },
);
if (!response.ok) {
  console.error(`Discord answered ${response.status}: ${await response.text()}`);
  process.exit(1);
}
console.log(`Registered ${COMMANDS.length} commands.`);
