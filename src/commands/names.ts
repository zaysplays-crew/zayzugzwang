/** The only place command names are written. Members see these, so changing one means re-registering. */
export const NAMES = {
  link: "zz-link",
  unlink: "zz-unlink",
  profile: "zz-profile",
  help: "zz-help",
} as const;

export type CommandKey = keyof typeof NAMES;

/** A command as it appears in messages, for example `/zz-link`. */
export function slash(key: CommandKey): string {
  return `\`/${NAMES[key]}\``;
}
