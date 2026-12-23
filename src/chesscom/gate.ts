const LEASE_MS = 20_000;
const WAIT_MS = 8_000;
const RETRY_MS = 400;

/** Chess.com asked us to slow down, or too many lookups are queued. */
export class BusyError extends Error {
  override name = "BusyError";
}

/**
 * Runs `work` while holding the only permission to call Chess.com. Workers run
 * many invocations at once, and Chess.com only promises not to limit serial calls.
 */
export async function withGate<T>(db: D1Database, work: () => Promise<T>): Promise<T> {
  const token = crypto.randomUUID();
  const deadline = Date.now() + WAIT_MS;
  for (;;) {
    const now = Date.now();
    const taken = await db
      .prepare(
        "UPDATE api_gate SET lease_token = ?1, lease_until = ?2 WHERE id = 1 AND lease_until <= ?3 AND blocked_until <= ?3",
      )
      .bind(token, now + LEASE_MS, now)
      .run();
    if (taken.meta.changes > 0) break;
    const gate = await db
      .prepare("SELECT blocked_until FROM api_gate WHERE id = 1")
      .first<{ blocked_until: number }>();
    if (!gate || gate.blocked_until > now || now + RETRY_MS > deadline) throw new BusyError();
    await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
  }
  try {
    return await work();
  } finally {
    await db
      .prepare("UPDATE api_gate SET lease_until = 0 WHERE id = 1 AND lease_token = ?1")
      .bind(token)
      .run();
  }
}

/** Stops every invocation from calling Chess.com until `until` (ms). */
export async function blockGate(db: D1Database, until: number): Promise<void> {
  await db
    .prepare("UPDATE api_gate SET blocked_until = MAX(blocked_until, ?1) WHERE id = 1")
    .bind(until)
    .run();
}
