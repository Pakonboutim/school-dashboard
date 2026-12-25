import type { CheckinRecord } from '@/lib/sheets'
import { thaiDate, type Term } from '@/lib/terms'
import TermSwitch from './TermSwitch'

export default function TermSummary({ term, today, records, rawCount, elapsed, planned, missingDays }: {
  term: Term; today: string; records: CheckinRecord[]
  rawCount: number; elapsed: number; planned: number; missingDays: string[]
}) {
  const dates = new Set<string>()
  const present = new Set<string>(), late = new Set<string>(), leave = new Set<string>()
  for (const record of records) {
    const date = record.timestamp.slice(0, 10)
    dates.add(date)
    const key = date + ':' + record.student_id
    if (record.status === 'มาเรียนปกติ') present.add(key)
    if (record.status === 'มาสาย') late.add(key)
    if (record.status === 'ลาป่วย' || record.status === 'ลากิจ') leave.add(key)
  }
  return (
    <>
      <TermSwitch term={term} today={today} />
      <section style={{ borderLeft: '3px solid #58a6ff', background: '#161b22', padding: '12px 16px',
        borderRadius: 8, fontSize: 15, color: '#c9d1d9', marginBottom: 20 }}>
        <strong>เทอม {term.sem} · วันเรียนตามปฏิทิน {elapsed} จาก {planned} วัน</strong>
        <div style={{ marginTop: 6, fontSize: 14 }}>
          บันทึกทั้งหมด {rawCount.toLocaleString('th-TH')} รายการ · ในวันเรียน {records.length.toLocaleString('th-TH')} รายการ ({dates.size} วัน)
          {rawCount > records.length && <> · วันหยุด {(rawCount - records.length).toLocaleString('th-TH')} รายการ</>}
        </div>
        <div style={{ display: 'flex', gap: '6px 20px', flexWrap: 'wrap', marginTop: 8 }}>
          <span style={{ color: '#56d999' }}>มาปกติ {present.size.toLocaleString('th-TH')}</span>
          <span style={{ color: '#ffbf61' }}>มาสาย {late.size.toLocaleString('th-TH')}</span>
          <span style={{ color: '#d2a8ff' }}>ลา {leave.size.toLocaleString('th-TH')}</span>
          <small style={{ color: '#a6b3c3' }}>แต่ละสถานะนับคนละ 1 ครั้งต่อวัน</small>
        </div>
        {missingDays.length > 0 && <details style={{ marginTop: 10, fontSize: 13, color: '#ffbf61' }}>
          <summary style={{ cursor: 'pointer' }}>ทั้งโรงเรียนไม่มีบันทึก {missingDays.length} วันเรียน · ตรวจสอบก่อนใช้ยอดขาด</summary>
          <p style={{ marginTop: 6 }}>{missingDays.map(thaiDate).join(' · ')}</p>
        </details>}
      </section>
    </>
  )
}
