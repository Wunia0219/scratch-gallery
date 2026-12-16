export const insertPlay = 'INSERT INTO plays(game,event,played_at) VALUES (?,?,?) ON CONFLICT(game,event) DO NOTHING'
export const saveScore = `INSERT INTO scores(key,game,event,player,floor,score,achieved_at) VALUES (?,?,?,?,?,?,?)
  ON CONFLICT(key) DO UPDATE SET event=excluded.event, player=excluded.player,
    floor=excluded.floor, score=excluded.score, achieved_at=excluded.achieved_at
  WHERE excluded.floor > scores.floor OR
    (excluded.floor = scores.floor AND (excluded.score > scores.score OR
      (excluded.score = scores.score AND excluded.achieved_at < scores.achieved_at)))`
export function scoreValues(key, entry) {
  return [key, entry.gameId, entry.eventId, entry.player, entry.floor, entry.score, entry.achievedAt]
}

export function galleryStore(db) {
  return {
    async readCounts(ids) {
      const counts = Object.fromEntries(ids.map(id => [id, 0]))
      const { results } = await db.prepare('SELECT game, count FROM totals').all()
      for (const row of results) if (Object.hasOwn(counts, row.game)) counts[row.game] = row.count
      return counts
    },
    async recordPlay({ gameId, eventId }) {
      const [, totals] = await db.batch([
        db.prepare(insertPlay).bind(gameId, eventId, new Date().toISOString()),
        db.prepare('SELECT count FROM totals WHERE game=?').bind(gameId),
      ])
      return totals.results[0].count
    },
    async topScores(game) {
      const { results } = await db.prepare(`SELECT player,floor,score,achieved_at AS achievedAt FROM scores
        WHERE game=? ORDER BY floor DESC,score DESC,achieved_at,key LIMIT 5`).bind(game).all()
      return results
    },
    async saveBest(key, entry) {
      await db.prepare(saveScore).bind(...scoreValues(key, entry)).run()
    },
  }
}
