export const insertPlay = 'INSERT INTO plays(game,event,played_at) VALUES (?,?,?) ON CONFLICT(game,event) DO NOTHING'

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
  }
}
