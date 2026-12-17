export const PAGE_SIZE = 9

export function galleryPath(role, page = 1) {
  const base = role === 'teacher' ? '/teachers/' : '/students/'
  return page === 1 ? base : `${base}page/${page}/`
}

export function galleryRoute(path) {
  const match = path.match(/^\/(students|teachers)\/(?:page\/([1-9]\d{0,5})\/)?$/)
  if (!match || match[2] === '1') return null
  return { creatorType: match[1] === 'teachers' ? 'teacher' : 'student', page: Number(match[2] || 1) }
}

export function galleryMetadata(role, page) {
  const teacher = role === 'teacher'
  const suffix = page > 1 ? ` 第 ${page} 頁` : ''
  return {
    title: `${teacher ? '老師' : '學生'} Scratch 作品集${suffix}｜東勢長頸鹿`,
    description: (teacher ? '瀏覽東勢長頸鹿老師設計的 Scratch 遊戲、教學示範與互動創作。' : '瀏覽東勢長頸鹿學生完成的 Scratch 遊戲與互動創作，依班級、裝置或關鍵字探索作品。') + suffix,
  }
}
