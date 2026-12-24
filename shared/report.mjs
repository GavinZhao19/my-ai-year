import {roles,crewStats} from './roles.mjs'
import { TOOLS, VERSION, HOUR_CUT, validDate, dayOfYear, dayIndex, sum, zeros, later, peakIndex } from './catalog.mjs'
import {modelKey,rankModels} from './models.mjs'

export const BUCKETS = ['input','read','write','output','other']
export const COUNTERS = ['events','sessions','files','unreadable','invalid','unmetered','removed','replayCount','replayTokens','stepOnlyCount','stepOnlyTokens','backfill','backfillDays']
export const newFields = () => ({input:0, read:0, write:0, output:0, other:0})

export function emptySource(id) {
  return { id, roles:{},children:0,skills:[],days:{}, models:{}, hours:zeros(24), latest:null, midnights:[], fields:newFields(),
    ...Object.fromEntries(COUNTERS.map(k => [k,0])) }
}
export function validateYear(year) {
  if (!Number.isInteger(year) || year < 2000 || year > 2099) throw new Error('年份应在 2000 至 2099 之间')
  return year
}
const check = ok => { if (!ok) throw new Error('文件不符合年报格式，请选择由 My AI Year 导出的 JSON 汇总。') }
const nat = n => { check(Number.isSafeInteger(n) && n >= 0); return n }

// Reconstruct, never merge an untrusted file into application state.
export function readReport(raw) {
  check(raw && raw.version === VERSION && ['demo','local','manual'].includes(raw.kind))
  const year = validateYear(raw.year)
  check(typeof raw.zone === 'string' && raw.zone.length <= 64 && /^[a-z0-9._/+-]+$/i.test(raw.zone))
  new Intl.DateTimeFormat('en', {timeZone:raw.zone})
  check(validDate(raw.through, year) && Array.isArray(raw.sources) && raw.sources.length <= Object.keys(TOOLS).length)
  const ids = new Set()
  const sources = raw.sources.map(x => {
    check(x && typeof x.id === 'string' && Object.hasOwn(TOOLS, x.id) && !ids.has(x.id))
    ids.add(x.id)
    const s = emptySource(x.id)
    if(x.snapshot===true)s.snapshot=true
    for (const k of COUNTERS) s[k] = nat(x[k] ?? 0)
    for (const k of BUCKETS) s.fields[k] = nat(x.fields?.[k] ?? 0)
    check(x.days && typeof x.days === 'object' && Object.keys(x.days).length <= 366)
    for (const [key, value] of Object.entries(x.days)) {
      check(validDate(key, year) && key <= raw.through && nat(value) > 0)
      s.days[key] = value
    }
    const total = nat(sum(Object.values(s.days)))
    check(sum(Object.values(s.fields)) === total && s.backfill <= total)
    if (x.models!=null) {
      check(typeof x.models==='object' && !Array.isArray(x.models) && Object.keys(x.models).length<=512)
      for (const [raw,amount] of Object.entries(x.models)) {
        const id=modelKey(raw)
        if (id && nat(amount)) s.models[id]=(s.models[id]||0)+amount
      }
      check(sum(Object.values(s.models))<=total)
    }
    check(Array.isArray(x.hours) && x.hours.length === 24)
    for(const [key,n] of Object.entries(x.roles||{})) if(Object.hasOwn(roles,key)&&nat(n))s.roles[key]=n
    check(sum(Object.values(s.roles))<=total)
    s.children=nat(x.children??0)
    check(s.children<=s.events)
    if(x.skills!=null){
      check(Array.isArray(x.skills)&&x.skills.length<=100000)
      s.skills=[...new Set(x.skills.filter(n=>Number.isSafeInteger(n)&&n>0&&n<=100000))]
    }
    s.hours = x.hours.map(nat)
    check(sum(s.hours) <= total)
    check(Array.isArray(x.midnights) && x.midnights.length <= 366)
    s.midnights = [...new Set(x.midnights)].map(date => { check(Object.hasOwn(s.days,date)); return date })
    if (x.latest) {
      const {date,time} = x.latest
      check(typeof date === 'string' && Object.hasOwn(s.days,date) && typeof time === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time))
      s.latest = {date,time}
    }
    return s
  })
  nat(sum(sources.flatMap(x => Object.values(x.days))))
  return { version:VERSION, year, zone:raw.zone, through:raw.through, kind:raw.kind, sources }
}

export function summarize(report, include) {
  const { year, zone, through, kind } = report
  const sources = report.sources.filter(s => !include || include.has(s.id))
  const days = zeros((Date.UTC(year+1,0,1) - Date.UTC(year,0,1)) / 86400000)
  const months = zeros(12), hours = zeros(24), fields = newFields(), midnights = new Set()
  const monthTools = Array.from({length:12}, () => [])
  const ranks = []
  let events=0, sessions=0, latest=null, backfill=0
  for (const s of sources) {
    const total = sum(Object.values(s.days))
    if (!total) continue
    const month = zeros(12)
    for (const [date,value] of Object.entries(s.days)) {
      const m = Number(date.slice(5,7))-1
      days[dayIndex(date)] += value
      months[m] += value
      month[m] += value
    }
    const name = TOOLS[s.id]
    ranks.push({id:s.id, name, total, days:Object.keys(s.days).length, month})
    month.forEach((value,m) => { if (value) monthTools[m].push({id:s.id, name, value}) })
    for (let i=0;i<24;i++) hours[i] += s.hours[i]
    for (const k of BUCKETS) fields[k] += s.fields[k]
    for (const date of s.midnights) midnights.add(date)
    if (s.latest) latest = later(latest, {...s.latest, name})
    events += s.events
    sessions += s.sessions
    backfill += s.backfill
  }
  const total = sum(months)
  const models=rankModels(sources)
  const knownModels=sum(models.map(m=>m.total))
  const count = days.filter(Boolean).length
  ranks.sort((a,b) => b.total - a.total || a.id.localeCompare(b.id))
  monthTools.forEach(a => a.sort((x,y) => y.value - x.value || x.id.localeCompare(y.id)))
  let streak = 0, streakEnd = -1, run = 0, weekends = 0, weekendDays=0
  const first = days.findIndex(Boolean), last = days.findLastIndex(Boolean)
  let gap = 0, rest = 0, gapEnd = -1
  days.forEach((v,i) => {
    run = v ? run+1 : 0
    if (run>streak) { streak=run; streakEnd=i }
    if (i>first && i<last) {
      rest = v ? 0 : rest+1
      if (rest > gap) { gap=rest; gapEnd=i }
    }
    if (v && [0,6].includes(new Date(Date.UTC(year,0,i+1)).getUTCDay())) { weekends+=v; weekendDays++ }
  })
  const peak = peakIndex(days), timed = sum(hours)
  const night = sum(hours.slice(0,HOUR_CUT))
  const peakHour = peakIndex(hours), peakMonth = peakIndex(months)
  const main = ranks[0] ?? null
  const day = n => n>=0 ? dayOfYear(year,n) : null
  return {
    ...crewStats(sources),year,zone,through,kind,sources,days,hours,months,ranks,monthTools,total,count,fields,events,sessions,
    models,topModel:models[0]??null,knownModels,unknownModels:total-knownModels,
    main,first:day(first),last:day(last),peakDate:day(peak),peakValue:days[peak]||0,weekends,weekendDays,
    latest,night,timed,midnights:midnights.size,peakHour,peakMonth,streak,streakStart:day(streakEnd-streak+1),
    streakEnd:day(streakEnd),gap,gapStart:day(gapEnd-gap+1),gapEnd:day(gapEnd),
    activeMonths:months.filter(Boolean).length,backfill,cache:fields.read+fields.write
  }
}
