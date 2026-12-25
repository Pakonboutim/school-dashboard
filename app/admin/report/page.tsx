import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { getAcademicCalendar, getTodayThai } from '@/lib/sheets'
import { selectTerm } from '@/lib/terms'
import ReportPage from '@/components/ReportPage'
import TermSwitch from '@/components/TermSwitch'

export default async function Page({ searchParams }: { searchParams: { sem?: string } }) {
  const session = await getServerSession(authOptions)
  if (!session || session.role === 'student') return null
  const calendar = await getAcademicCalendar(session.access_token || 'public', session.sheetId)
  const today = getTodayThai()
  const term = selectTerm(calendar.terms, today, searchParams.sem)
  if (!term || term.start > today) return <TermSwitch term={term} today={today} />
  return <>
    <TermSwitch term={term} today={today} />
    <ReportPage key={term.sem} term={term} end={term.end < today ? term.end : today} />
  </>
}
