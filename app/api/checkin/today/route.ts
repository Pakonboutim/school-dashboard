import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { loadTerm, calcStats, getTodayThai } from '@/lib/sheets'

export const revalidate = 0

export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const token    = (session as any).access_token || 'public'
  const sheetId  = session.sheetId
  if (!sheetId) return NextResponse.json({ error: 'ไม่พบ Sheet ID' }, { status: 400 })
  const today = getTodayThai()
  const data = await loadTerm(token, sheetId, undefined, today)
  const checkins = (data?.schoolRecords || []).filter(r => r.timestamp.startsWith(today))
  const students = data?.students || []

  // filter ตาม role
  let filtered = checkins
  if (session.role === 'teacher') {
    filtered = checkins.filter(r => r.grade === session.grade && r.classroom === session.classroom)
  } else if (session.role === 'student') {
    filtered = checkins.filter(r => r.student_id === session.studentId)
  }

  const total = session.role === 'teacher'
    ? students.filter(s => s.grade === session.grade && s.classroom === session.classroom).length
    : session.role === 'student' ? 1 : students.length
  const stats = calcStats(filtered, total)
  if (!checkins.length) stats.absent = 0

  return NextResponse.json({ stats, sheetId, today: getTodayThai() })
}
