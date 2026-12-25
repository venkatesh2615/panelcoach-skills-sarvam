import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

function fixture() {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  for (const file of ["schema.sql", "learners.sql"]) {
    db.exec(readFileSync(new URL(file, import.meta.url), "utf8"));
  }
  return db;
}

test("base and learner schemas apply together to an empty SQLite database", () => {
  const db = fixture();
  const tables = db.prepare(
    "SELECT name FROM sqlite_master WHERE type='table'"
  ).all().map(row => row.name);
  for (const table of [
    "learners", "learner_sessions", "learner_interviews",
    "learner_activity", "interviews", "limits"
  ]) assert.ok(tables.includes(table), table);
  for (const index of ["sessions_owner", "learner_history", "activity_time"]) {
    assert.ok(db.prepare("SELECT 1 FROM sqlite_master WHERE type='index' AND name=?").get(index), index);
  }
  db.close();
});

test("account deletion cascades sessions and activity while assignments remain separate", () => {
  const db = fixture();
  db.prepare("INSERT INTO learners(id,subject,name,email,joined,last_login) VALUES('a','sub-a','A','a@example.org',1,1)").run();
  db.prepare("INSERT INTO interviews(id,config,scheduled,status,report) VALUES('assigned','{}',1,'Scheduled','{}')").run();
  db.prepare("INSERT INTO learner_sessions VALUES('digest','a',9999999999999)").run();
  db.prepare("INSERT INTO learner_interviews VALUES('assigned','a')").run();
  db.prepare("INSERT INTO learner_activity VALUES('a','sql',1,'{}')").run();
  db.prepare("DELETE FROM learners WHERE id='a'").run();
  for (const table of ["learner_sessions", "learner_interviews", "learner_activity"]) {
    assert.equal(db.prepare("SELECT count(*) AS n FROM "+table).get().n,0,table);
  }
  assert.ok(db.prepare("SELECT id FROM interviews WHERE id='assigned'").get());
  assert.throws(() => db.prepare("INSERT INTO learner_activity VALUES('missing','sql',1,'{}')").run(),/FOREIGN KEY/);
  db.close();
});
