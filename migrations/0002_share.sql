-- 結果ごとの共有（/r/<code>）。画像はブラウザーで描いた共有カード（JPEG 1200×630、300KB まで）を、そのまま置く。
-- 90 日たったものは、新しく共有されるときに少しずつ消す（functions/api/share.js）。手で消すのは scripts/share_admin.mjs。
CREATE TABLE IF NOT EXISTS share (
  code TEXT PRIMARY KEY,           -- URL の /r/<code>（英数字 10 文字）
  ids TEXT NOT NULL,               -- 動画 ID を「,」でつないだもの（1 曲か 10 曲）
  img BLOB NOT NULL,               -- 共有カード（JPEG）
  bytes INTEGER NOT NULL,
  created INTEGER NOT NULL,        -- UNIX 秒
  ip TEXT NOT NULL                 -- IP のハッシュ（回数制限と、いたずらをまとめて消すため。生の IP は置かない）
);
CREATE INDEX IF NOT EXISTS share_created ON share (created);
CREATE INDEX IF NOT EXISTS share_ip ON share (ip);

-- 共有の回数制限：IP のハッシュごとの、1 時間あたりの数
CREATE TABLE IF NOT EXISTS share_rate (
  ip TEXT NOT NULL,
  hour INTEGER NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (ip, hour)
);
