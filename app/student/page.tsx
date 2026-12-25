export const dynamic = 'force-dynamic'

import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { loadTerm } from '@/lib/sheets'
import TermSwitch from '@/components/TermSwitch'
import { redirect } from 'next/navigation'
import StudentClient from '@/components/StudentClient'

export default async function StudentPage({ searchParams }: { searchParams: { sem?: string } }) {
  const session = await getServerSession(authOptions)
  if (!session) redirect('/login')

  const token   = (session as any).access_token || 'public'
  const sheetId = session.sheetId
  const sid     = session.studentId

  if (!sid) return (
    <div style={{ textAlign: 'center', color: '#f85149', padding: '2rem', fontFamily: 'Sarabun, sans-serif' }}>
      ไม่พบรหัสนักเรียน กรุณาติดต่อครู
    </div>
  )

  const data = await loadTerm(token, sheetId, searchParams.sem)
  if (!data) return <TermSwitch />
  const { term, today, records: all, students: allStudents, schoolDays } = data
  const records  = all
    .filter(r => r.student_id === sid)
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))

  const studentInfo = allStudents.find(s => s.student_id === sid)

  // นับ unique วันที่ (1 วัน = 1 ครั้ง)
  const days = new Set(schoolDays)
  const schoolRecords = records.filter(r => days.has(r.timestamp.slice(0, 10)))
  const presentDays  = new Set(schoolRecords.filter(r => r.status === 'มาเรียนปกติ').map(r => r.timestamp.slice(0,10)))
  const lateDays     = new Set(schoolRecords.filter(r => r.status === 'มาสาย').map(r => r.timestamp.slice(0,10)))
  const leaveDays    = new Set(schoolRecords.filter(r => r.status === 'ลากิจ' || r.status === 'ลาป่วย').map(r => r.timestamp.slice(0,10)))

  const present      = presentDays.size
  const late         = lateDays.size
  const leaveCount   = leaveDays.size
  const scannedDays  = new Set([...presentDays, ...lateDays, ...leaveDays])
  const scanned      = scannedDays.size
  const absent       = Math.max(0, schoolDays.length - scanned)
  const pct          = schoolDays.length > 0 ? Math.round((scanned / schoolDays.length) * 100) : 0

  // วันนี้
  const todayRecs  = records.filter(r => r.timestamp.startsWith(today))
  const todayMorn  = todayRecs.find(r => r.status !== 'กลับบ้าน')
  const todayHome  = todayRecs.find(r => r.status === 'กลับบ้าน')

  return (
    <>
    <TermSwitch term={term} today={today} />
    <StudentClient key={term.sem} current={today >= term.start && today <= term.end}
      records={records}
      stats={{ present, late, leaveCount, absent, pct, total: schoolDays.length, scanned }}
      todayMorn={todayMorn || null}
      todayHome={todayHome || null}
      studentInfo={studentInfo || null}
      studentId={sid}
      grade={session.grade || ''}
      classroom={session.classroom || ''}
    />
    </>
  )
}
