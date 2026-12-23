import { NotFoundError } from "./chesscom/client.ts";
import { BusyError } from "./chesscom/gate.ts";
import { slash } from "./commands/names.ts";

/** A friendly sentence for anything that can go wrong during a lookup. */
export function friendlyError(error: unknown): string {
  if (error instanceof NotFoundError) {
    return `I couldn't find that player on Chess.com. Check the spelling, or if the name changed recently, use ${slash("link")} with the new one.`;
  }
  if (error instanceof BusyError) {
    return "Lots of lookups are happening right now. Please try again in a minute.";
  }
  return "I couldn't get an answer from Chess.com just now. Please try again in a few minutes.";
}
