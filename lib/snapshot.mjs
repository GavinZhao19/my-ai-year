import {createHash} from 'node:crypto'
import {clock} from './collect.mjs'
import {validDate} from '../shared/catalog.mjs'
import {validateYear} from '../shared/report.mjs'

export function period(args={},now=new Date(),zone=Intl.DateTimeFormat().resolvedOptions().timeZone) {
 const raw=args['as-of']
 if(raw!==undefined) {
   if(args.through!==undefined)throw Error('精确截止时刻和截止日只能指定一个。')
   const fmt=/^(\d{4}-\d\d-\d\d)T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/
   if(!fmt.test(raw)||!validDate(raw.slice(0,10),Number(raw.slice(0,4)))||!Number.isFinite(Date.parse(raw))||Date.parse(raw)>+now)throw Error('请使用含时区且不晚于现在的有效 ISO 截止时间。')
   now=new Date(raw)
 }
 const today=clock(zone)(now)[0]
 const year=validateYear(Number(args.year??(args.through??today).slice(0,4)))
 if(raw!==undefined && year!==Number(today.slice(0,4)))throw Error('截止时刻与统计年份不一致。')
 if(year>Number(today.slice(0,4)))throw Error('请选择今年或更早的年份。')
 const through=args.through??(year===Number(today.slice(0,4))?today:year+'-12-31')
 if(!validDate(through,year)||through>today)throw Error('截止日与年份不符或在未来。')
 return {year,zone,through,now}
}
export const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
export function audit(s,report,at) {
 if(!s||s.data.sample||!s.hasDays||report.kind!=='local'||report.sources.some(x=>x.backfillDays))throw Error('没有可核实的本机明细，不能用示例或旧年报代替。')
 const daily=Object.entries(s.data.days).sort(([a],[b])=>a.localeCompare(b))
 const sum=xs=>xs.reduce((a,b)=>a+b,0)
 const monthly=Array(12).fill(0)
 const combined={}
 let day='',amount=0
 for(const [d,n] of daily){
   if(n>amount){day=d;amount=n}
   monthly[Number(d.slice(5,7))-1]+=n
 }
 for(const row of s.data.harness){
   const ds=s.data.harnessDays[row.name]
   if(!ds||sum(Object.values(ds))!==row.tokens)throw Error('工具用量与逐日合计不符。')
   for(const [d,v] of Object.entries(ds))combined[d]=(combined[d]||0)+v
 }
 const highest=Math.max(...monthly)
 if(sum(s.data.harness.map(t=>t.tokens))!==s.total || daily.some(([d,v])=>combined[d]!==v)||
    monthly.some((n,i)=>s.months[i]!==n)||sum(monthly)!==s.total||day!==s.peakDate||amount!==s.peakValue||
    monthly.indexOf(highest)!==s.peakMonth||highest!==s.monthHigh)throw Error('总数、工具、日历或峰值复核失败。')
 const sources=report.sources.map(x=>({id:x.id,events:x.events,files:x.files,skipped:x.removed,invalid:x.invalid,unreadable:x.unreadable,
    total:sum(Object.values(x.days)),cached:x.fields.read+x.fields.write}))
 if(sum(sources.map(x=>x.total))!==s.total||sources.some(x=>x.cached>x.total))throw Error('文件计量与合计不符。')
 return {method:'local-v6',through:s.through,zone:report.zone,asOf:at.toISOString(),days:daily.length,months:monthly,
   peakDay:[day,amount],peakMonth:[s.peakMonth+1,highest],sources,total:s.total,
   assigned:{harness:s.total,roles:s.knownAgents,models:s.knownModels},
   counted:sources.reduce((n,r)=>n+r.events,0),
   digest:digest(JSON.stringify(s.data))}
}
