import { readCalendar, selectTerm, termRange, type Term } from './terms'
import { google } from 'googleapis'

export interface CheckinRecord {
  timestamp: string
  student_id: string
  prefix: string
  fname: string
  lname: string
  grade: string
  classroom: string
  number: string
  status: string
  time: string
  image_url: string
  note?: string
}

export interface Student {
  student_id: string
  school_code: string
  prefix: string
  fname: string
  lname: string
  grade: string
  classroom: string
  number: string
  academic_year: string
  status: string
}

function getAuth(accessToken: string) {
  const oauth2 = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
  )
  oauth2.setCredentials({ access_token: accessToken })
  return oauth2
}

// ค้นหา Sheet "เช็คชื่อ" ใน Drive ของครู
export async function findSchoolSheet(accessToken: string, sheetId?: string): Promise<string | null> {
  // ถ้ามี sheetId อยู่แล้ว (จาก session) ใช้เลย
  if (sheetId) return sheetId

  if (!accessToken || accessToken === 'public') return null
  try {
    const drive = google.drive({ version: 'v3', auth: getAuth(accessToken) })
    const res   = await drive.files.list({
      q: "name contains 'เช็คชื่อ' and mimeType='application/vnd.google-apps.spreadsheet' and trashed=false",
      fields: 'files(id,name)',
      orderBy: 'createdTime desc',
      pageSize: 5,
    })
    return res.data.files?.[0]?.id || null
  } catch (e) {
    console.error('[sheets] findSchoolSheet:', e)
    return null
  }
}

export async function listSchoolSheets(accessToken: string) {
  try {
    const drive = google.drive({ version: 'v3', auth: getAuth(accessToken) })
    const res   = await drive.files.list({
      q: "name contains 'เช็คชื่อ' and mimeType='application/vnd.google-apps.spreadsheet' and trashed=false",
      fields: 'files(id,name,createdTime)',
      orderBy: 'createdTime desc',
      pageSize: 20,
    })
    return res.data.files || []
  } catch { return [] }
}

async function getRows(accessToken: string, sheetId: string, tab: string): Promise<string[][]> {
  // ถ้าไม่มี token ลอง Service Account ก่อน แล้วค่อย fallback public CSV
  if (!accessToken || accessToken === 'public') {
    try {
      const auth = new google.auth.GoogleAuth({
        credentials: {
          client_email: process.env.GOOGLE_SERVICE_EMAIL,
          private_key:  process.env.GOOGLE_SERVICE_KEY?.replace(/\\n/g, '\n'),
        },
        scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
      })
      const sheets = google.sheets({ version: 'v4', auth: await auth.getClient() as any })
      const res    = await sheets.spreadsheets.values.get({
        spreadsheetId: sheetId,
        range: `${tab}!A:Z`,
      })
      return (res.data.values || []) as string[][]
    } catch (e) {
      console.error(`[sheets] SA failed for ${tab}, trying public:`, e)
      return getRowsPublic(sheetId, tab)
    }
  }
  try {
    const sheets = google.sheets({ version: 'v4', auth: getAuth(accessToken) })
    const res    = await sheets.spreadsheets.values.get({
      spreadsheetId: sheetId,
      range: `${tab}!A:Z`,
    })
    return (res.data.values || []) as string[][]
  } catch (e) {
    console.error(`[sheets] getRows ${tab} OAuth failed, trying public:`, e)
    return getRowsPublic(sheetId, tab)
  }
}

async function getRowsPublic(sheetId: string, tab: string): Promise<string[][]> {
  try {
    const encoded = encodeURIComponent(tab)
    const url = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=${encoded}`
    const res = await fetch(url, { next: { revalidate: 0 } })
    if (!res.ok) return []
    // Force UTF-8 decoding
    const buffer = await res.arrayBuffer()
    const text = new TextDecoder('utf-8').decode(buffer)
    return text.trim().split('\n').map(line => {
      const cells: string[] = []
      let cur = '', inQ = false
      for (const ch of line) {
        if (ch === '"') { inQ = !inQ }
        else if (ch === ',' && !inQ) { cells.push(cur.trim()); cur = '' }
        else cur += ch
      }
      cells.push(cur.trim())
      return cells
    })
  } catch (e) {
    console.error(`[sheets] getRowsPublic ${tab}:`, e)
    return []
  }
}

const HEADER_MAP: Record<string, string> = {
  'วันที่เวลา':    'timestamp',
  'timestamp':     'timestamp',
  'รหัสนักเรียน': 'student_id',
  'student_id':    'student_id',
  'คำนำหน้า':     'prefix',
  'prefix':        'prefix',
  'ชื่อ':          'fname',
  'fname':         'fname',
  'นามสกุล':      'lname',
  'lname':         'lname',
  'ห้องเรียน':    'grade',
  'grade':         'grade',
  'ชั้น':          'grade',
  'ห้อง':          'classroom',
  'classroom':     'classroom',
  'เลขที่':        'number',
  'number':        'number',
  'สถานะ':         'status',
  'status':        'status',
  'เวลา':          'time',
  'time':          'time',
  'รูปภาพ':        'image_url',
  'image_url':     'image_url',
  'school_code':   'school_code',
  'รหัสโรงเรียน': 'school_code',
  'academic_year': 'academic_year',
  'ปีการศึกษา':   'academic_year',
}

function toObjects<T>(rows: string[][]): T[] {
  if (rows.length < 2) return []
  let hi = 0
  for (let i = 0; i < Math.min(rows.length, 3); i++) {
    if (rows[i].some(v => v && !v.startsWith('⚠️') && !v.includes('FREE'))) { hi = i; break }
  }
  const rawHeaders = rows[hi]
  const headers    = rawHeaders.map(h => HEADER_MAP[h?.trim()] || h?.trim() || '')
  return rows.slice(hi + 1)
    .filter(r => r.some(v => v?.trim()))
    .map(r => {
      const o: Record<string, string> = {}
      headers.forEach((h, i) => { if (h) o[h] = r[i]?.trim() || '' })
      return o as T
    })
}

// Attendance is stored in a single tab. Resolve terms from the workbook, never from the tab name.
export async function getAcademicCalendar(token: string, sheetId: string) {
  return readCalendar(sheetId ? await getRows(token, sheetId, 'AcademicCalendar') : [])
}

export async function getTermRecords(token: string, sheetId: string, term: Term,
  today: string, from = term.start, to = term.end): Promise<CheckinRecord[]> {
  const range = termRange(term, today, from, to)
  if (!range) return []
  const rows = await getRows(token, sheetId, 'Checkin_เทอม1')
  const records = toObjects<CheckinRecord>(rows)
  return records.filter(r => {
    const day = r.timestamp?.slice(0, 10)
    return day >= range.start && day <= range.end
  }).map(normalizeRecord)
}

export async function loadTerm(token: string, sheetId: string, requested?: string, date?: string) {
  const today = getTodayThai()
  const calendar = await getAcademicCalendar(token, sheetId)
  const term = selectTerm(calendar.terms, today, requested, date)
  if (!term) return null
  const [records, students] = await Promise.all([
    getTermRecords(token, sheetId, term, today), getAllStudents(token, sheetId),
  ])
  const end = term.end < today ? term.end : today
  const schedule = countSchoolDays(term.start, term.end, calendar.holidays, calendar.schoolOpenDays)
  const schoolDays = schedule.filter(day => day <= end)
  const scheduled = new Set(schoolDays)
  const schoolRecords = records.filter(r => scheduled.has(r.timestamp.slice(0, 10)))
  const recorded = new Set(schoolRecords.map(r => r.timestamp.slice(0, 10)))
  const missingDays = schoolDays.filter(day => day < today && !recorded.has(day))
  const latest = schoolRecords.reduce((max, r) => r.timestamp.slice(0, 10) > max ? r.timestamp.slice(0, 10) : max, '')
  const day = date || (end === today && today >= term.start ? today : latest || end)
  return { term, today, end, day, records, students, schoolDays, schoolRecords, missingDays, planned: schedule.length }
}

export function weeklyStats(records: CheckinRecord[], total: number, term: Term, day: string) {
  const days = []
  for (let i = 6; i >= 0; i--) {
    const d = new Date(day + 'T00:00:00Z')
    d.setUTCDate(d.getUTCDate() - i)
    const date = d.toISOString().slice(0, 10)
    if (date < term.start || date > term.end) continue
    const daily = records.filter(r => r.timestamp.startsWith(date))
    const stats = calcStats(daily, daily.length ? total : 0)
    days.push({ date, weekday: d.getUTCDay(), isWeekend: !daily.length,
      present: stats.present, late: stats.late, absent: stats.absent,
      total: stats.total, presentPct: stats.presentPct })
  }
  return days
}

// normalize record — จัดการกรณี grade/classroom รวมกันหรือแยกกัน
function normalizeRecord(r: any): CheckinRecord {
  // grade อาจเป็น "ม.3" และ classroom แยกอีก column
  // หรือ grade เป็น "ม.3/2" รวมกัน
  let grade     = r.grade     || ''
  let classroom = r.classroom || ''

  if (grade.includes('/') && !classroom) {
    const parts = grade.split('/')
    grade       = parts[0].trim()
    classroom   = parts[1].trim()
  }

  // image_url อาจอยู่ใน key ต่างๆ
  const image_url = r.image_url || r['รูปภาพ'] || ''

  return {
    timestamp:  r.timestamp  || r['วันที่เวลา'] || '',
    student_id: r.student_id || r['รหัสนักเรียน'] || '',
    prefix:     r.prefix     || r['คำนำหน้า'] || '',
    fname:      r.fname      || r['ชื่อ'] || '',
    lname:      r.lname      || r['นามสกุล'] || '',
    grade,
    classroom,
    number:     r.number     || r['เลขที่'] || '',
    status:     r.status     || r['สถานะ'] || '',
    time:       r.time       || r['เวลา'] || '',
    image_url,
  }
}

// คืนวันที่ปัจจุบันในเวลาไทย
export function getTodayThai(): string {
  return new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

export async function getAllStudents(token: string, sheetId: string) {
  return toObjects<Student>(await getRows(token, sheetId, 'Students'))
}

export async function getStudentById(token: string, sheetId: string, id: string) {
  const all = await getAllStudents(token, sheetId)
  return all.find(s => s.student_id === id) || null
}

export function calcStats(records: CheckinRecord[], total: number) {
  const isLeave = (r: CheckinRecord) => r.status === 'ลากิจ' || r.status === 'ลาป่วย'

  // อ่านช่วงเวลาจาก note field
  const getPeriod = (r: CheckinRecord): 'allday' | 'morning' | 'afternoon' => {
    const n = r.note || ''
    if (n.includes('ทั้งวัน')) return 'allday'
    if (n.includes('ครึ่งวันบ่าย')) return 'afternoon'
    return 'morning'  // default = เช้า
  }

  // unique student_id ที่มาเรียนปกติ/มาสาย
  const presentIds = new Set(records.filter(r => r.status === 'มาเรียนปกติ').map(r => r.student_id))
  const lateIds    = new Set(records.filter(r => r.status === 'มาสาย').map(r => r.student_id))

  // unique student_id ที่ลา แยกตามช่วง
  const leaveAllIds       = new Set<string>()
  const leaveMorningIds   = new Set<string>()
  const leaveAfternoonIds = new Set<string>()

  records.filter(isLeave).forEach(r => {
    const sid    = r.student_id
    const period = getPeriod(r)
    if (period === 'allday') {
      leaveAllIds.add(sid)
      leaveMorningIds.add(sid)
      leaveAfternoonIds.add(sid)
    } else if (period === 'afternoon') {
      leaveAfternoonIds.add(sid)
    } else {
      leaveMorningIds.add(sid)
    }
  })

  // unique leaveCount (นับแต่ละคนครั้งเดียว)
  const leaveUniqueIds = new Set([...leaveMorningIds, ...leaveAfternoonIds])

  // กลับบ้าน unique
  const homeIds = new Set(records.filter(r => r.status === 'กลับบ้าน').map(r => r.student_id))

  // ไม่สแกนเช้า = สแกนกลับบ้านแต่ไม่มี record เช้า (ถือว่ามาโรงเรียน ไม่นับขาด)
  const noMorningScanIds = new Set(
    [...homeIds].filter(id =>
      !presentIds.has(id) && !lateIds.has(id) && !leaveUniqueIds.has(id)
    )
  )

  // นับมา = มาปกติ + มาสาย (ไม่ซ้ำกัน)
  const present       = presentIds.size
  const late          = lateIds.size
  const leave         = homeIds.size
  const leaveCount    = leaveUniqueIds.size
  const noMorningScan = noMorningScanIds.size

  // scanned = คนที่มาหรือลา หรือสแกนกลับบ้าน (ไม่นับว่าขาด)
  const scannedIds = new Set([...presentIds, ...lateIds, ...leaveUniqueIds, ...noMorningScanIds])
  const scanned    = scannedIds.size

  return {
    present, late, leave, leaveCount, noMorningScan, scanned,
    leaveAllIds, leaveMorningIds, leaveAfternoonIds,
    absent: Math.max(0, total - scanned),
    total,
    presentPct: total > 0 ? Math.round(((present + late) / total) * 100) : 0,
  }
}

// ดึงปฏิทินการศึกษาจาก AcademicCalendar sheet
export interface CalendarData {
  semesterStart: string  // วันเปิดเทอม
  semesterEnd:   string  // วันปิดเทอม
  holidays:      Set<string> // วันหยุดราชการ (YYYY-MM-DD)
  schoolOpenDays: Set<string> // วันที่เปิดเรียนแม้เป็นวันหยุด (YYYY-MM-DD)
}

export async function getCalendarData(token: string, sheetId: string, sem: 1|2 = 1): Promise<CalendarData> {
  const { terms, holidays, schoolOpenDays } = await getAcademicCalendar(token, sheetId)
  const term = terms.find(t => t.sem === sem)
  return { semesterStart: term?.start || '', semesterEnd: term?.end || '', holidays, schoolOpenDays }
}

// นับวันเรียนจริง (ไม่นับวันหยุดราชการ + เสาร์-อาทิตย์)
export function countSchoolDays(start: string, end: string, holidays: Set<string>, schoolOpenDays: Set<string> = new Set()): string[] {
  const days: string[] = []
  const s = new Date(start + 'T00:00:00Z')
  const e = new Date(end   + 'T00:00:00Z')
  for (let d = new Date(s); d <= e; d.setUTCDate(d.getUTCDate() + 1)) {
    const dow = d.getUTCDay()
    const iso = d.toISOString().slice(0, 10)
    // ถ้าเป็นวันที่กำหนดให้เปิดเรียนพิเศษ → นับเสมอ
    if (schoolOpenDays.has(iso)) { days.push(iso); continue }
    if (dow === 0 || dow === 6) continue  // เสาร์-อาทิตย์
    if (holidays.has(iso)) continue       // วันหยุดราชการ
    days.push(iso)
  }
  return days
}
