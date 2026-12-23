export const CODE_LIFETIME_MS = 48 * 60 * 60_000;
export const CHECK_COOLDOWN_MS = 15_000;

// No 0/O or 1/I/L, which are easy to mix up when typing on a phone.
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const CODE_LENGTH = 8;

export function createCode(): string {
  let code = "ZAY";
  while (code.length < 3 + CODE_LENGTH) {
    const [byte = 255] = crypto.getRandomValues(new Uint8Array(1));
    // Skip the uneven tail so every letter is equally likely.
    if (byte < ALPHABET.length * 8) code += ALPHABET[byte % ALPHABET.length];
  }
  return code;
}

/** True when the code appears in the location, ignoring case, spaces and punctuation. */
export function locationHasCode(location: string, code: string): boolean {
  return location.toUpperCase().replace(/[^A-Z0-9]/g, "").includes(code);
}
