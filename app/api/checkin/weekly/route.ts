import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { loadTerm, weeklyStats } from '@/lib/sheets'

export const revalidate = 0

export async function GET(req: Request) {
  const session = await getServerSession(authOptions)
  if (!session?.access_token)
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const data = await loadTerm(session.access_token, session.sheetId, new URL(req.url).searchParams.get('sem') || undefined)
  if (!data) return NextResponse.json({ days: [] })
  const matches = (r: { student_id: string; grade: string; classroom: string }) =>
    session.role === 'admin' || (session.role === 'student' ? r.student_id === session.studentId
      : r.grade === session.grade && r.classroom === session.classroom)
  const days = weeklyStats(data.schoolRecords.filter(matches), data.students.filter(matches).length, data.term, data.day)
  return NextResponse.json({ days })
}
