import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { loadTerm } from '@/lib/sheets'

export const revalidate = 0

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const sid = req.nextUrl.searchParams.get('studentId') || session.studentId
  if (session.role === 'student' && sid !== session.studentId)
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const data = await loadTerm(session.access_token || 'public', session.sheetId, req.nextUrl.searchParams.get('sem') || undefined)
  const records = (data?.schoolRecords || []).filter(r => r.student_id === sid &&
    (session.role !== 'teacher' || (r.grade === session.grade && r.classroom === session.classroom)))

  const present = records.filter(r => r.status === 'มาเรียนปกติ').length
  const late    = records.filter(r => r.status === 'มาสาย').length
  const leave   = records.filter(r => r.status === 'กลับบ้าน').length

  return NextResponse.json({
    records: records.sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
    stats: { present, late, leave, total: present + late },
  })
}
