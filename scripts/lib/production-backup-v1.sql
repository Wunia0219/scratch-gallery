CREATE TABLE IF NOT EXISTS plays (
  game TEXT NOT NULL, event TEXT NOT NULL, played_at TEXT NOT NULL,
  PRIMARY KEY(game, event)
);
CREATE TABLE IF NOT EXISTS totals (game TEXT PRIMARY KEY, count INTEGER NOT NULL);
CREATE TRIGGER IF NOT EXISTS count_play AFTER INSERT ON plays
BEGIN
  INSERT INTO totals(game, count) VALUES (NEW.game, 1)
  ON CONFLICT(game) DO UPDATE SET count = count + 1;
END;

CREATE TABLE IF NOT EXISTS scores (
  key TEXT PRIMARY KEY, game TEXT NOT NULL, event TEXT NOT NULL, player TEXT NOT NULL,
  floor INTEGER NOT NULL, score INTEGER NOT NULL, achieved_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ranked ON scores(game, floor DESC, score DESC, achieved_at, key);
