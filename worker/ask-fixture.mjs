import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { base64url } from "jose";
export function makeD1() {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  for (const file of [
    "schema.sql",
    "sources.sql",
    "learners.sql",
    "reviewers.sql",
    "tutor-rooms.sql",
  ]) {
    db.exec(readFileSync(new URL(file, import.meta.url), "utf8"));
  }
  const wrap = (stmt, args = []) => ({
    bind: (...next) => wrap(stmt, next),
    first: async () => stmt.get(...args) ?? null,
    all: async () => ({ results: stmt.all(...args) }),
    run: async () => stmt.run(...args),
  });
  const prepare = (sql) => wrap(db.prepare(sql));
  return {
    db,
    d1: {
      prepare,
      batch: async (stmts) => {
        db.exec("BEGIN");
        try {
          const out = [];
          for (const s of stmts) out.push(await s.run());
          db.exec("COMMIT");
          return out;
        } catch (err) {
          db.exec("ROLLBACK");
          throw err;
        }
      },
    },
  };
}

export async function seedOwnerSession(db) {
  const ownerId = "owner-1";
  const token = "raw-owner-session-token";
  const digest = base64url.encode(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)),
    ),
  );
  const now = Date.now();
  db.prepare(
    "INSERT INTO learners(id,subject,name,email,joined,last_login) VALUES(?,?,?,?,?,?)",
  ).run(ownerId, "sub-owner", "Owner Admin", "owner@example.org", now, now);
  db.prepare(
    "INSERT INTO learner_sessions(digest,owner,expires) VALUES(?,?,?)",
  ).run(digest, ownerId, now + 86400000);
  return { ownerId, cookie: "__Host-learner=" + token };
}
