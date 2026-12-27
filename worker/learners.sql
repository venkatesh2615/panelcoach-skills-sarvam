CREATE TABLE IF NOT EXISTS learners(id TEXT PRIMARY KEY, subject TEXT NOT NULL UNIQUE, name TEXT NOT NULL, email TEXT NOT NULL, picture TEXT, joined INTEGER NOT NULL, last_login INTEGER NOT NULL, preferences TEXT DEFAULT '{}');
CREATE TABLE IF NOT EXISTS learner_sessions(digest TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS sessions_owner ON learner_sessions(owner);
CREATE TABLE IF NOT EXISTS learner_interviews(interview TEXT PRIMARY KEY REFERENCES interviews(id) ON DELETE CASCADE, owner TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE);
CREATE INDEX IF NOT EXISTS learner_history ON learner_interviews(owner);
CREATE TABLE IF NOT EXISTS learner_activity(owner TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE, id TEXT NOT NULL, at INTEGER NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(owner,id));
CREATE INDEX IF NOT EXISTS activity_time ON learner_activity(owner,at);

-- Ask AI. The principal is derived from the current session, never a model argument.
CREATE TABLE IF NOT EXISTS ask_threads(
 id TEXT PRIMARY KEY, principal TEXT NOT NULL, owner TEXT REFERENCES learners(id) ON DELETE CASCADE,
 scope TEXT NOT NULL, title TEXT NOT NULL, updated INTEGER NOT NULL, expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ask_recent ON ask_threads(principal,scope,updated);
CREATE INDEX IF NOT EXISTS ask_expiry ON ask_threads(expires);
CREATE TABLE IF NOT EXISTS ask_turns(
 id TEXT PRIMARY KEY, thread TEXT NOT NULL REFERENCES ask_threads(id) ON DELETE CASCADE,
 at INTEGER NOT NULL, question TEXT NOT NULL, response TEXT, feedback TEXT,
 UNIQUE(thread,at)
);
CREATE INDEX IF NOT EXISTS ask_history ON ask_turns(thread,at);
CREATE TABLE IF NOT EXISTS ask_runs(
 id TEXT PRIMARY KEY, at INTEGER NOT NULL, surface TEXT NOT NULL, metrics TEXT NOT NULL, inr REAL
);
CREATE INDEX IF NOT EXISTS ask_run_time ON ask_runs(at);
CREATE TABLE IF NOT EXISTS ask_invites(
 request TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
 fingerprint TEXT NOT NULL, interview TEXT NOT NULL, state TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ask_plans(
 owner TEXT PRIMARY KEY REFERENCES learners(id) ON DELETE CASCADE,
 saved INTEGER NOT NULL, plan TEXT NOT NULL
);
