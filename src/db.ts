export interface Pending {
  chess_username: string;
  code: string;
  expires_at: number;
  last_checked_at: number;
}

export async function getLinkedUsername(db: D1Database, userId: string): Promise<string | null> {
  return db
    .prepare("SELECT chess_username FROM links WHERE discord_user_id = ?1")
    .bind(userId)
    .first<string>("chess_username");
}

export async function deleteExpiredPending(db: D1Database, now: number): Promise<void> {
  await db.prepare("DELETE FROM pending WHERE expires_at <= ?1").bind(now).run();
}

export async function getPending(
  db: D1Database,
  userId: string,
  now: number,
): Promise<Pending | null> {
  return db
    .prepare(
      `SELECT chess_username, code, expires_at, last_checked_at FROM pending
       WHERE discord_user_id = ?1 AND expires_at > ?2`,
    )
    .bind(userId, now)
    .first<Pending>();
}

export async function savePending(
  db: D1Database,
  userId: string,
  username: string,
  code: string,
  expiresAt: number,
): Promise<void> {
  await db
    .prepare(
      `INSERT OR REPLACE INTO pending (discord_user_id, chess_username, code, expires_at)
       VALUES (?1, ?2, ?3, ?4)`,
    )
    .bind(userId, username, code, expiresAt)
    .run();
}

export async function markChecked(db: D1Database, userId: string, now: number): Promise<void> {
  await db
    .prepare("UPDATE pending SET last_checked_at = ?2 WHERE discord_user_id = ?1")
    .bind(userId, now)
    .run();
}

/**
 * Turns a proven pending link into a real one, replacing the member's old link and
 * any previous owner of the account. Does nothing (returns false) if the pending
 * link is gone, for example because the member ran /unlink in the meantime.
 */
export async function completeLink(
  db: D1Database,
  userId: string,
  pending: Pending,
  now: number,
): Promise<boolean> {
  const { chess_username: username, code } = pending;
  const stillPending =
    "EXISTS (SELECT 1 FROM pending WHERE discord_user_id = ?1 AND chess_username = ?2 AND code = ?3)";
  const results = await db.batch([
    db
      .prepare(
        `DELETE FROM cache WHERE ${stillPending} AND chess_username IN
         (SELECT chess_username FROM links WHERE discord_user_id = ?1)`,
      )
      .bind(userId, username, code),
    db
      .prepare(
        `DELETE FROM links WHERE (discord_user_id = ?1 OR chess_username = ?2) AND ${stillPending}`,
      )
      .bind(userId, username, code),
    db
      .prepare(
        `INSERT INTO links (discord_user_id, chess_username, verified_at)
         SELECT ?1, ?2, ?4 WHERE ${stillPending}`,
      )
      .bind(userId, username, code, now),
    db.prepare("DELETE FROM pending WHERE discord_user_id = ?1 AND code = ?2").bind(userId, code),
  ]);
  return (results[2]?.meta.changes ?? 0) > 0;
}

/** True if anything at all is stored about the member. */
export async function hasMemberData(db: D1Database, userId: string): Promise<boolean> {
  const found = await db
    .prepare(
      `SELECT EXISTS (SELECT 1 FROM links WHERE discord_user_id = ?1)
           OR EXISTS (SELECT 1 FROM pending WHERE discord_user_id = ?1) AS found`,
    )
    .bind(userId)
    .first<number>("found");
  return found === 1;
}

/** Deletes everything stored about a member. Returns false if there was nothing. */
export async function deleteMember(db: D1Database, userId: string): Promise<boolean> {
  const results = await db.batch([
    db
      .prepare(
        `DELETE FROM cache WHERE chess_username IN
         (SELECT chess_username FROM links WHERE discord_user_id = ?1)`,
      )
      .bind(userId),
    db.prepare("DELETE FROM links WHERE discord_user_id = ?1").bind(userId),
    db.prepare("DELETE FROM pending WHERE discord_user_id = ?1").bind(userId),
  ]);
  return results.some((result) => result.meta.changes > 0);
}
