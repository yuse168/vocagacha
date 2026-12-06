-- みんなで回した回数（イベントメーター）。D1（SQLite）。
-- 合計は 1 行だけ。UPDATE ... SET total = total + ? は 1 文で足すので、同時に送られても数え漏れ・二重カウントが出ない。
CREATE TABLE IF NOT EXISTS event_total (
  id TEXT PRIMARY KEY,
  total INTEGER NOT NULL DEFAULT 0,
  goal INTEGER NOT NULL
);
INSERT OR IGNORE INTO event_total (id, total, goal) VALUES ('songs3000', 0, 10000);

-- いたずら対策：IP のハッシュ（生の IP は保存しない）ごとの、1 分あたりの回数
CREATE TABLE IF NOT EXISTS event_rate (
  ip TEXT NOT NULL,
  minute INTEGER NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (ip, minute)
);
