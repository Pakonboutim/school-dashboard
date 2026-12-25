'use client'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { thaiDate, type Term } from '@/lib/terms'

export default function TermSwitch({ term, today }: { term?: Term; today?: string }) {
  const path = usePathname()
  const query = useSearchParams()
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, marginBottom: 18 }}>
      <nav aria-label="ภาคเรียน" style={{ display: 'flex', gap: 4, padding: 4, borderRadius: 12, background: '#21262d' }}>
        {[1, 2].map(sem => {
          const params = new URLSearchParams(query.toString())
          params.set('sem', String(sem))
          params.delete('date')
          const active = term?.sem === sem
          return <Link key={sem} href={path + '?' + params.toString()} prefetch={false}
            aria-current={active ? 'page' : undefined}
            style={{ color: active ? '#fff' : '#c9d1d9', background: active ? '#1f6feb' : 'transparent',
              fontSize: 15, padding: '9px 20px', fontWeight: 600, borderRadius: 9, textDecoration: 'none' }}>
            เทอม {sem}
          </Link>
        })}
      </nav>
      <div style={{ fontSize: 14, color: '#b1bac4' }}>
        {term ? <>{thaiDate(term.start)} – {thaiDate(term.end)}
          {today && today < term.start && ' · ยังไม่เปิดเทอม'}
          {today && today >= term.start && today < term.end && ' · นับถึง ' + thaiDate(today)}
        </> : 'ไม่พบช่วงวันที่ของเทอมนี้ กรุณาตรวจสอบปฏิทินวิชาการ'}
      </div>
    </div>
  )
}
