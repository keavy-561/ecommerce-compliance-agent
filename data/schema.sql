PRAGMA foreign_keys=ON;
PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS reviews(
 task_id TEXT PRIMARY KEY, created_at TEXT NOT NULL, market TEXT NOT NULL,
 poc INTEGER NOT NULL, decision TEXT NOT NULL, failed INTEGER NOT NULL,
 result TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS recent ON reviews(created_at DESC);
CREATE TABLE IF NOT EXISTS review_findings(
 task_id TEXT NOT NULL REFERENCES reviews(task_id), policy_id TEXT NOT NULL,
 category TEXT NOT NULL, status TEXT NOT NULL, details TEXT NOT NULL,
 PRIMARY KEY(task_id,policy_id)
);
CREATE TABLE IF NOT EXISTS feedback(
 id INTEGER PRIMARY KEY,task_id TEXT NOT NULL REFERENCES reviews(task_id),
 decision TEXT NOT NULL CHECK(decision IN ('PASS','REVIEW','BLOCK')),
 reason TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS task_feedback ON feedback(task_id,id DESC);
CREATE TABLE IF NOT EXISTS evaluation_runs(
 id INTEGER PRIMARY KEY, dataset TEXT NOT NULL, created_at TEXT NOT NULL, result TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS strategy_events(
 id TEXT NOT NULL, version INTEGER NOT NULL, status TEXT NOT NULL,
 actor TEXT NOT NULL, reason TEXT NOT NULL, snapshot TEXT NOT NULL,
 created TEXT NOT NULL, PRIMARY KEY(id,version)
);
