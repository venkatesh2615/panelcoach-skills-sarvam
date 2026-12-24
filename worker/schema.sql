CREATE TABLE IF NOT EXISTS personas(id TEXT PRIMARY KEY, profile TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS interviews(
 id TEXT PRIMARY KEY, config TEXT NOT NULL, scheduled INTEGER NOT NULL,
 nonce TEXT, started INTEGER, status TEXT DEFAULT 'Scheduled', report TEXT, pdf BLOB
);
CREATE INDEX IF NOT EXISTS slots ON interviews(scheduled);
CREATE TABLE IF NOT EXISTS events(interview TEXT, offset INTEGER, label TEXT);
CREATE TABLE IF NOT EXISTS chunks(interview TEXT, seq INTEGER, created INTEGER, PRIMARY KEY(interview,seq));
CREATE TABLE IF NOT EXISTS limits(ip TEXT, day INTEGER, count INTEGER, PRIMARY KEY(ip,day));
CREATE TABLE IF NOT EXISTS agent_events(
 id TEXT PRIMARY KEY, interview TEXT, at INTEGER NOT NULL, details TEXT NOT NULL, inr REAL
);
CREATE INDEX IF NOT EXISTS agent_timeline ON agent_events(interview,at);
CREATE TABLE IF NOT EXISTS practice_panels(id TEXT PRIMARY KEY, settings TEXT NOT NULL);
