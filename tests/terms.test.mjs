// Run with node --experimental-strip-types --test tests/terms.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { readCalendar, selectTerm, termRange } from '../lib/terms.ts'

const rows = [
  ['date', 'name', 'type', 'note'],
  ['2026-05-18', 'เปิดเทอม 1', 'semester_start', 'เทอม 1'],
  ['2026-10-12', 'ปิดเทอม 1', 'semester_end', 'เทอม 1'],
  ['2026-11-02', 'เปิดเทอม 2', 'semester_start', 'เทอม 2'],
  ['2027-03-26', 'ปิดเทอม 2', 'semester_start', 'เทอม 2'],
]
const { terms } = readCalendar(rows)
test('closing label wins over an incorrect start type, even across years', () => {
  assert.deepEqual(terms[1], { sem: 2, start: '2026-11-02', end: '2027-03-26' })
  assert.equal(selectTerm(terms, '2027-01-03').sem, 2)
  assert.equal(selectTerm(terms, '2026-11-01').sem, 1)
  assert.equal(selectTerm(terms, '2026-11-02').sem, 2)
  assert.equal(selectTerm(terms, '2026-11-02', '1').sem, 1)
  assert.equal(selectTerm(terms, '2026-11-02', null, '2026-10-31'), undefined)
})
test('reports include boundary dates but exclude breaks, future dates and other terms', () => {
  assert.deepEqual(termRange(terms[0], '2026-12-25'), { start: '2026-05-18', end: '2026-10-12' })
  assert.deepEqual(termRange(terms[1], '2026-11-02', '2026-11-01', '2026-11-30'), { start: '2026-11-02', end: '2026-11-02' })
  assert.equal(termRange(terms[1], '2026-10-31'), null)
  assert.equal(termRange(terms[0], '2026-12-25', '2026-11-02'), null)
})
test('missing dates and conflicting calendars never borrow another term', () => {
  assert.equal(selectTerm(readCalendar(rows.slice(0, 4)).terms, '2026-11-03', '2'), undefined)
  const overlap = rows.map(row => row.map(v => v === '2026-10-12' ? '2026-11-03' : v))
  assert.equal(readCalendar(overlap).terms.length, 0)
})
