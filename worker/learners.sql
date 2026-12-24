CREATE TABLE IF NOT EXISTS learners(id TEXT PRIMARY KEY, subject TEXT NOT NULL UNIQUE, name TEXT NOT NULL, email TEXT NOT NULL, picture TEXT, joined INTEGER NOT NULL, last_login INTEGER NOT NULL, preferences TEXT DEFAULT '{}');
CREATE TABLE IF NOT EXISTS learner_sessions(digest TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS sessions_owner ON learner_sessions(owner);
CREATE TABLE IF NOT EXISTS learner_interviews(interview TEXT PRIMARY KEY REFERENCES interviews(id) ON DELETE CASCADE, owner TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE);
CREATE INDEX IF NOT EXISTS learner_history ON learner_interviews(owner);
CREATE TABLE IF NOT EXISTS learner_activity(owner TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE, id TEXT NOT NULL, at INTEGER NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(owner,id));
CREATE INDEX IF NOT EXISTS activity_time ON learner_activity(owner,at);
