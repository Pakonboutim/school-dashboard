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
  const { grade, classroom } = session
  const scannedAtAll = new Set(filtered.map(r => r.student_id))
  const morningIds = new Set(filtered.filter(r => r.status !== 'กลับบ้าน').map(r => r.student_id))
  const homeIds = new Set(filtered.filter(r => r.status === 'กลับบ้าน').map(r => r.student_id))
  const absentStudents = classStudents.filter(s => !scannedAtAll.has(s.student_id))
  const noMorningScanStu = classStudents.filter(s => homeIds.has(s.student_id) && !morningIds.has(s.student_id))

  const summary = <TermSummary term={term} today={today} records={records} rawCount={rawCount}
    elapsed={data.schoolDays.length} planned={data.planned} missingDays={data.missingDays} />
  if (!records.length) return <>{summary}<p style={{ color: '#b1bac4' }}>ยังไม่มีข้อมูลในเทอมนี้</p></>

  const statCards = [
    { label: 'มาปกติ',          value: stats.present,          color: '#2ecc71', bg: '#0a3a1a' },
    { label: 'มาสาย',           value: stats.late,             color: '#f39c12', bg: '#3c2d00' },
    { label: 'ขาดเรียน',        value: stats.absent,           color: '#e74c3c', bg: '#3c1a1a' },
    { label: 'กลับบ้าน',        value: stats.leave,            color: '#3498db', bg: '#0a2a4a' },
    { label: 'ไม่สแกนเช้า',    value: stats.noMorningScan || 0, color: '#e67e22', bg: '#3a1f00' },
    { label: 'ลา',               value: stats.leaveCount || 0, color: '#9b59b6', bg: '#2d1a40' },
    { label: 'นักเรียนทั้งหมด', value: stats.total,           color: '#8b949e', bg: '#21262d' },
  ]

  return (
    <>
      {summary}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.5rem' }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 600, color: '#e6edf3' }}>{isToday ? 'ภาพรวมวันนี้' : 'วันล่าสุดที่มีข้อมูล'}</h1>
          <p style={{ color: '#8b949e', fontSize: 14, marginTop: 4 }}>
            ชั้น {grade} ห้อง {classroom} · {thaiDate(day)}
          </p>
        </div>
        {isToday && <ClientTime />}
      </div>

      {!filtered.length && <p style={{ color: '#b1bac4' }}>{data.schoolDays.includes(day) ? 'ยังไม่มีข้อมูลเช็กชื่อของวันนี้' : 'วันนี้เป็นวันหยุดตามปฏิทินโรงเรียน'}</p>}
      {filtered.length > 0 && <>
      {/* Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 12, marginBottom: '1.5rem' }}>
        {statCards.map(s => (
          <div key={s.label} style={{ background: '#161b22', border: '1px solid #30363d', borderRadius: 12, padding: '1rem' }}>
            <div style={{ fontSize: 28, fontWeight: 700, color: s.color }}>{s.value}</div>
            <div style={{ fontSize: 12, color: '#8b949e', marginTop: 4 }}>{s.label}</div>
          </div>
        ))}
      </div>
      </>}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', marginBottom: '1.5rem' }}>
        {/* Weekly Chart */}
        <div style={{ background: '#161b22', border: '1px solid #30363d', borderRadius: 12, padding: '1.25rem' }}>
          <WeeklyChart days={days} />
        </div>

        {/* Recent */}
        <div style={{ background: '#161b22', border: '1px solid #30363d', borderRadius: 12, padding: '1.25rem' }}>
          <RecentScans records={recent} />
        </div>
      </div>

      {/* นักเรียนขาดวันนี้ */}
      {filtered.length > 0 && absentStudents.length > 0 && (
        <div style={{ background: '#161b22', border: '1px solid #e74c3c44', borderRadius: 12, padding: '1.25rem', marginBottom: '1rem' }}>
          <h2 style={{ fontSize: 15, fontWeight: 600, color: '#e74c3c', marginBottom: '1rem' }}>
            ❌ ขาดเรียน ({absentStudents.length} คน)
          </h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {absentStudents
              .sort((a: any, b: any) => parseInt(a.number) - parseInt(b.number))
              .map((s: any) => (
                <div key={s.student_id} style={{
                  background: '#e74c3c15', border: '1px solid #e74c3c33',
                  borderRadius: 8, padding: '6px 12px', fontSize: 13,
                }}>
                  <span style={{ color: '#6e7681', marginRight: 6 }}>{s.number}</span>
                  <span style={{ color: '#e6edf3' }}>{s.prefix}{s.fname} {s.lname}</span>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* ไม่สแกนเช้า */}
      {noMorningScanStu.length > 0 && (
        <div style={{ background: '#161b22', border: '1px solid #e67e2244', borderRadius: 12, padding: '1.25rem' }}>
          <h2 style={{ fontSize: 15, fontWeight: 600, color: '#e67e22', marginBottom: '1rem' }}>
            ⚠️ ไม่สแกนเช้า ({noMorningScanStu.length} คน)
          </h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {noMorningScanStu
              .sort((a: any, b: any) => parseInt(a.number) - parseInt(b.number))
              .map((s: any) => (
                <div key={s.student_id} style={{
                  background: '#e67e2215', border: '1px solid #e67e2233',
                  borderRadius: 8, padding: '6px 12px', fontSize: 13,
                }}>
                  <span style={{ color: '#6e7681', marginRight: 6 }}>{s.number}</span>
                  <span style={{ color: '#e6edf3' }}>{s.prefix}{s.fname} {s.lname}</span>
                </div>
              ))}
          </div>
        </div>
      )}
    </>
  )
}
