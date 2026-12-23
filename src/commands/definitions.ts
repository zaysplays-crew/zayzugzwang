import {
  ApplicationCommandOptionType,
  type RESTPostAPIChatInputApplicationCommandsJSONBody,
} from "discord-api-types/v10";
import { NAMES } from "./names.ts";

export const COMMANDS: RESTPostAPIChatInputApplicationCommandsJSONBody[] = [
  {
    name: NAMES.link,
    description: "Connect your Chess.com account",
    options: [
      {
        name: "username",
        description: "Your Chess.com username",
        type: ApplicationCommandOptionType.String,
        required: true,
        max_length: 100,
      },
    ],
  },
  { name: NAMES.unlink, description: "Disconnect your Chess.com account and delete your saved data" },
  {
    name: NAMES.profile,
    description: "See a member's chess ratings",
    options: [
      {
        name: "member",
        description: "Whose ratings? Leave empty for your own",
        type: ApplicationCommandOptionType.User,
      },
    ],
  },
  { name: NAMES.help, description: "What this bot can do" },
];
