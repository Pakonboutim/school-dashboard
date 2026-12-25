export const dynamic = 'force-dynamic'

import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { loadTerm, calcStats, weeklyStats } from '@/lib/sheets'
import { thaiDate } from '@/lib/terms'
import TermSummary from '@/components/TermSummary'
import TermSwitch from '@/components/TermSwitch'
import WeeklyChart from '@/components/WeeklyChart'
import ClientTime from '@/components/ClientTime'
import RecentScans from '@/components/RecentScans'
import { redirect } from 'next/navigation'

export default async function DashboardPage({ searchParams }: { searchParams: { sem?: string } }) {
  const session = await getServerSession(authOptions)
  if (!session) redirect('/login')
  if (session.role === 'student') redirect('/student')
  const data = await loadTerm(session.access_token || 'public', session.sheetId, searchParams.sem)
  if (!data) return <TermSwitch />
  const { term, today } = data
  const matches = (r: { grade: string; classroom: string }) => session.role !== 'teacher'
    || (r.grade === session.grade && r.classroom === session.classroom)
  const records = data.schoolRecords.filter(matches)
  const rawCount = data.records.filter(matches).length
  const classStudents = data.students.filter(matches)
  const day = today > term.end
    ? records.reduce((max, r) => r.timestamp.slice(0, 10) > max ? r.timestamp.slice(0, 10) : max, '') || data.day
    : data.day
  const filtered = records.filter(r => r.timestamp.startsWith(day))
  const stats = calcStats(filtered, classStudents.length)
  const recent = filtered.sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, 10)
  const days = weeklyStats(records, classStudents.length, term, day)
  const isToday = today === day

  const summary = <TermSummary term={term} today={today} records={records} rawCount={rawCount}
    elapsed={data.schoolDays.length} planned={data.planned} missingDays={data.missingDays} />
  if (!records.length) return <>{summary}<p style={{ color: '#b1bac4' }}>ยังไม่มีข้อมูลในเทอมนี้</p></>

  const statCards = [
    { label: 'มาปกติ',      value: stats.present,        color: '#2ecc71', bg: '#0a3a1a' },
    { label: 'มาสาย',       value: stats.late,            color: '#f39c12', bg: '#3c2d00' },
    { label: 'ขาดเรียน',    value: stats.absent,          color: '#e74c3c', bg: '#3c1a1a' },
    { label: 'กลับบ้าน',    value: stats.leave,           color: '#3498db', bg: '#0a2a4a' },
    { label: 'ไม่สแกนเช้า', value: stats.noMorningScan,   color: '#e67e22', bg: '#3a1f00' },
    { label: 'ลา',           value: stats.leaveCount || 0, color: '#9b59b6', bg: '#2d1a40' },
    { label: 'นักเรียนทั้งหมด', value: stats.total,        color: '#8b949e', bg: '#21262d' },
  ]

  return (
    <>
      {summary}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.5rem' }}>
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 600, color: '#e6edf3' }}>{isToday ? 'ภาพรวมวันนี้' : 'วันล่าสุดที่มีข้อมูล'}</h1>
            <p style={{ color: '#8b949e', fontSize: 14, marginTop: 4 }}>{thaiDate(day)}</p>
          </div>
          {isToday && <ClientTime />}
        </div>

        {!filtered.length && <p style={{ color: '#b1bac4' }}>{data.schoolDays.includes(day) ? 'ยังไม่มีข้อมูลเช็กชื่อของวันนี้' : 'วันนี้เป็นวันหยุดตามปฏิทินโรงเรียน'}</p>}
      {filtered.length > 0 && <>
      {/* Stats */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 12, marginBottom: '1.5rem' } as any}>
          {statCards.map(s => (
            <div key={s.label} style={{ background: '#161b22', border: '1px solid #30363d', borderRadius: 12, padding: '1rem' }}>
              <div style={{ fontSize: 28, fontWeight: 700, color: s.color }}>{s.value}</div>
              <div style={{ fontSize: 12, color: '#8b949e', marginTop: 4 }}>{s.label}</div>
            </div>
          ))}
        </div>
      </>}

        <div className='dashboard-grid' style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
          {/* Weekly Chart */}
          <div style={{ background: '#161b22', border: '1px solid #30363d', borderRadius: 12, padding: '1.25rem' }}>
            <WeeklyChart days={days} />
          </div>

          {/* Recent */}
          <div style={{ background: '#161b22', border: '1px solid #30363d', borderRadius: 12, padding: '1.25rem' }}>
            <RecentScans records={recent} />
          </div>
        </div>
      </>
  )
}
