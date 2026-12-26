import test from 'node:test'
import assert from 'node:assert/strict'
import { Collector, clock, usage } from '../lib/collect.mjs'
import { cursorCSV, combineCursor } from '../shared/csv.mjs'
import { period } from '../lib/snapshot.mjs'
import { readReport } from '../shared/report.mjs'

const now = new Date('2024-02-29T12:00:00Z')
const opts = { now, zone: 'UTC', year: 2024 }
const csv = rows => cursorCSV('Date,Total Tokens\r\n' + rows, opts)

test('inclusive cutoff on a leap day, with no inferred hour for date-only records', () => {
  const [s] = csv('2024-02-29,"1,000"\r\n2024-02-29T12:00:00Z,4\n2024-02-29T12:00:01Z,8').sources
  assert.deepEqual(s.days, {'2024-02-29': 1004})
  assert.equal(s.hours[12], 4)
  assert.equal(s.hours[0], 0)
  assert.deepEqual(s.midnights, [])
})

test('invalid counters cannot silently inflate token totals', () => {
  const [s] = csv('2024-02-28,"1,2"\n2024-02-28,1e9\n2024-02-28,3').sources
  assert.equal(s.invalid, 2)
  assert.deepEqual(s.days, {'2024-02-28': 3})
  const [zero] = cursorCSV('Date,Input (w/o Cache Write),Total Tokens\n2024-02-28,52,0', opts).sources
  assert.equal(zero.events, 0)
})

test('importing the same CSV twice replaces Cursor totals', () => {
  const report = csv('2024-02-01,13')
  assert.deepEqual(combineCursor(report, report), readReport(report))
})

test('deduplicate streamed updates while keeping unrelated rows', () => {
  const collector = new Collector('codex', {...opts, through:'2024-02-29', toLocal:clock('UTC')})
  const time='2024-02-01'
  collector.put({time, fields:usage(7,0)})
  for (const n of [4,8,5]) collector.put({time, key:'n:0', fields:usage(n,0)})
  const s = collector.finish()
  assert.equal(s.events, 2)
  assert.equal(s.removed, 2)
  assert.equal(s.days[time],15)
})

test('invalid calendar days and future cutoffs are rejected', () => {
  assert.throws(() => period({through:'2023-02-29'}, now, 'UTC'))
  assert.throws(() => period({'as-of':'2024-02-29T12:00:01Z'}, now, 'UTC'))
  assert.throws(() => cursorCSV('Date,Total Tokens', {...opts, through:'2024-02-30'}))
})
