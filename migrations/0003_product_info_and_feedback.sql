-- 商品ページから取り込んだ情報
ALTER TABLE items ADD COLUMN name TEXT;
ALTER TABLE items ADD COLUMN source_url TEXT;

-- アプリ内から送られたフィードバック。運営者（OWNER_EMAIL）だけが読める
CREATE TABLE feedback (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  context TEXT,
  read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX feedback_created ON feedback(created_at);
CREATE INDEX feedback_user ON feedback(user_id, created_at);
