export type Semester = 1 | 2
export interface Term {
  sem: Semester
  start: string
  end: string
}
export interface Calendar {
  terms: Term[]
  holidays: Set<string>
  schoolOpenDays: Set<string>
}

export function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(value + 'T00:00:00Z')
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value
}

// One workbook per academic year. Reject missing, ambiguous or overlapping periods.
export function readCalendar(rows: string[][]): Calendar {
  const headers = (rows[0] || []).map(h => h.trim().toLowerCase())
  const boundaries = { 1: { start: new Set<string>(), end: new Set<string>() },
                       2: { start: new Set<string>(), end: new Set<string>() } }
  const holidays = new Set<string>(), schoolOpenDays = new Set<string>()
  for (const row of rows.slice(1)) {
    const field = (key: string) => row[headers.indexOf(key)]?.trim() || ''
    const date = field('date'), type = field('type')
    if (!validDate(date)) continue
    if (type === 'holiday') { holidays.add(date); continue }
    if (type === 'school_open') { schoolOpenDays.add(date); continue }
    if (type !== 'semester_start' && type !== 'semester_end') continue
    const name = field('name'), note = field('note')
    const num = (name + ' ' + note).match(/(?:เทอม|ภาคเรียน|semester)\s*(?:ที่)?\s*([12๑๒])(?!\d)/i)?.[1]
      || note.match(/^[12๑๒]$/)?.[0]
    if (!num) continue
    const sem = num === '1' || num === '๑' ? 1 : 2
    // Some calendars label the closing event as semester_start.
    const action = name.match(/(เปิด|ปิด)\s*(?:เทอม|ภาคเรียน)/)?.[1]
    const isEnd = action ? action === 'ปิด' : type === 'semester_end'
    boundaries[sem][isEnd ? 'end' : 'start'].add(date)
  }
  const terms: Term[] = []
  for (const sem of [1, 2] as const) {
    const { start, end } = boundaries[sem]
    if (start.size !== 1 || end.size !== 1) continue
    const first = [...start][0], last = [...end][0]
    if (first <= last) terms.push({ sem, start: first, end: last })
  }
  if (terms.length === 2 && terms[0].end >= terms[1].start) terms.length = 0
  return { terms, holidays, schoolOpenDays }
}

export function selectTerm(terms: Term[], today: string, requested?: string | null, date?: string) {
  if (requested === '1' || requested === '2') return terms.find(t => String(t.sem) === requested)
  if (date) return terms.find(t => date >= t.start && date <= t.end)
  // Between semesters retain the most recently opened term.
  return [...terms].reverse().find(t => t.start <= today) || terms[0]
}

export function termRange(term: Term, today: string, from = term.start, to = term.end) {
  const start = from > term.start ? from : term.start
  const end = [to, today, term.end].sort()[0]
  return start <= end ? { start, end } : null
}

export function thaiDate(date: string) {
  return new Date(date + 'T00:00:00Z').toLocaleDateString('th-TH', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Bangkok',
  })
}
