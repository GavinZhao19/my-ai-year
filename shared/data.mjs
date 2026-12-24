import {TOOLS,sum,zeros,validDate,dayIndex,dayOfYear,pad,short} from './catalog.mjs'
import {readReport,summarize,validateYear} from './report.mjs'
import {percent} from './models.mjs'

// The local scanner and the embedded report share a single compact schema.
// It has no request IDs, user messages, project / path fields or times of day.
const check=(v,s)=>{if(!v)throw Error(s)}
const natural=(n,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=0&&n<=max
const amount=(n,max)=>{check(natural(n,max),'Token 请用非负整数，分项不能大于总量。');return n}
const pairs=(raw,n,title,cap)=>{
  check(Array.isArray(raw)&&raw.length<=cap,title+' 请用数组，最多 '+cap+' 项。')
  const seen=new Set()
  return raw.map(r=>{
    check(r&&typeof r.name==='string'&&r.name.trim()&&[...r.name].length<=80&&!/[<>\\\x00-\x1f\u202a-\u202e\u2066-\u2069]/u.test(r.name),title+' 有空白、过长或无效的名字。')
    const name=r.name.trim(),k=name.toLowerCase()
    check(!seen.has(k),title+' 中有重名，请先合并同名用量。')
    seen.add(k)
    return {name,tokens:r.tokens==null?null:amount(r.tokens,n)}
  })
}
const sort=(a,b)=>(b.tokens??-1)-(a.tokens??-1)
const add=rows=>sum(rows.map(x=>x.tokens||0))
function num(n,cap,label) {
  if(n==null)return null
  check(natural(n,cap),label+' 超出范围。')
  return n
}
export function fromScan(report){
 const s=summarize(readReport(report))
 if(!s.total)return null
 const rank=r=>({name:r.name,tokens:r.total})
 const result={through:s.through,total:s.total,cache:s.kind==='manual'?null:true,
  sample:s.kind==='demo',partial:s.ranks.some(r=>['qwenwork','copilot_cli'].includes(r.id))||s.sources.some(r=>r.unreadable||r.invalid),
  harness:s.ranks.map(r=>{
    const src=s.sources.find(x=>x.id===r.id)
    return {...rank(r),modelCount:Object.keys(src.models).length||null,
      ...(s.kind==='manual'?{}:{activeDays:r.days,first:Object.keys(src.days).sort()[0]})}
  }),
  roles:s.agents.map(rank),models:s.models.map(rank),children:s.children||null}
 if(s.kind==='manual')result.months=s.months
 else result.days=Object.fromEntries(s.days.flatMap((n,i)=>n?[[dayOfYear(s.year,i),n]]:[]))
 if(s.kind==='local'){
   const byId=new Map(s.sources.map(r=>[r.id,r]))
   result.harnessDays=Object.fromEntries(s.ranks.map(r=>[r.name,byId.get(r.id).days]))
   result.sources=s.sources.filter(r=>r.files||r.unreadable).map(src=>({
     id:src.id,events:src.events,unreadable:src.unreadable,invalid:src.invalid,
     replayCount:src.replayCount||0,replayTokens:src.replayTokens||0,
     stepOnlyCount:src.stepOnlyCount||0,stepOnlyTokens:src.stepOnlyTokens||0,
     cacheRead:src.fields.read,cacheWrite:src.fields.write
   }))
 }
 return result
}
export function parseInput(value) {
 if(typeof value!=='string')return normalize(value)
 let raw
 try{raw=JSON.parse(value.trim().replace(/^```(?:json)?\s*|\s*```$/gi,''))}
 catch{throw Error('请粘贴完整的 JSON 汇总，或选择程序导出的文件。')}
 return normalize(raw)
}
export function normalize(value){
 const v=value?.version===1?fromScan(value):value
 check(v&&typeof v.through==='string','请提供截至日期 through（YYYY-MM-DD）。')
 const year=validateYear(Number(v.through.slice(0,4))),through=v.through
 const date=x=>validDate(x,year)&&x<=through
 check(date(through),'截止日期无效。')
 const limit=dayIndex(through)+1,monthLimit=Number(through.slice(5,7))
 const total=amount(v.total)
 check(total>0,'没有可统计的 Token，不能用示例替代个人数据。')
 check(v.cache==null||typeof v.cache==='boolean','cache 需要 true、false 或 null。')
 const cache=v.cache??null
 const harness=pairs(v.harness??[],total,'Harness',256)
 // Several clients add an "unidentified" row to make the totals balance.
 // Check the total including this row, then report the remainder as coverage.
 const members=(arr,title,limit)=>{
   const list=pairs(arr??[],total,title,limit)
   check(add(list)<=total,'某个榜单的分项之和超过年度总量，请检查是否重复计入。')
   return list.filter(r=>!(r.tokens!=null&&/^(?:未识别|未归类|未标注|未知|不详|unknown|unidentified|unassigned|unclassified)(?:[ ·_-]*(?:角色|模型|agent|role|model|用量))?$/i.test(r.name)))
 }
 const roles=members(v.roles,'Agent 角色',128)
 const models=members(v.models,'模型',512)
 harness.forEach((r,i)=>{
   const row=v.harness[i]
   if(row.first!=null){check(date(row.first),'首次记录超出统计范围。');r.first=row.first}
   r.activeDays=num(row.activeDays,r.first?limit-dayIndex(r.first):limit,'工具活跃天数')
   r.modelCount=num(row.modelCount,50000,'工具模型数')||null
 })
 for(const a of [harness,roles,models]){
   a.sort(sort)
   check(add(a)<=total,'某个榜单的分项之和超过年度总量，请检查是否重复计入。')
 }
 const data={through,total,cache,sample:v.sample===true||v.example===true||v.demo===true,partial:v.partial===true,
    harness,roles,models,children:num(v.children,Number.MAX_SAFE_INTEGER,'子 Agent 数')}
 // Keep a bounded list of counters only. Never copy arbitrary source metadata.
 if(Array.isArray(v.sources)){
   const seen=new Set()
   data.sources=[]
   for(const src of v.sources){
     if(typeof src?.id!=='string'||!Object.hasOwn(TOOLS,src.id)||seen.has(src.id))continue
     seen.add(src.id)
     const fields={id:src.id}
     for(const key of ['events','unreadable','invalid','replayCount','replayTokens','stepOnlyCount','stepOnlyTokens','cacheRead','cacheWrite']){
       fields[key]=amount(src[key]??0)
     }
     const row=harness.find(r=>r.name===TOOLS[src.id])
     check(fields.cacheRead+fields.cacheWrite<=(row?.tokens??total),'单个工具的缓存超过用量。')
     check(fields.stepOnlyTokens<=(row?.tokens??total)&&fields.stepOnlyCount<=fields.events,'步骤明细超过了工具总量。')
     data.sources.push(fields)
   }
 }
 // A complete per-tool calendar can stand alone. Cross-check it against both
 // the tool ranking and the global calendar if supplied.
 let calendar=v.days
 if(v.harnessDays&&typeof v.harnessDays==='object'&&!Array.isArray(v.harnessDays)&&Object.keys(v.harnessDays).length){
   const daily={},rows=[]
   let matched=0
   for(const row of harness){
     if(!Object.hasOwn(v.harnessDays,row.name))continue
     const ds=v.harnessDays[row.name]
     check(ds&&typeof ds==='object'&&!Array.isArray(ds),'工具逐日表应为工具名称、日期及用量的映射。')
     matched++
     // An empty dictionary stands for a missing calendar in some AI exports.
     // Only an actual empty object is omitted, not a conflicting all-zero series.
     if(!Object.keys(ds).length)continue
     const clean={}
     for(const [d,value] of Object.entries(ds)){
       check(date(d),'工具逐日表含错误日期。')
       const n=amount(value,total)
       if(!n)continue
       clean[d]=n;daily[d]=(daily[d]||0)+n
     }
     const dates=Object.keys(clean).sort()
     check(row.tokens===sum(Object.values(clean)),'请核对 '+row.name+' 的逐日和工具总量。')
     check(row.activeDays==null||row.activeDays===dates.length,'工具活跃天数与日期不一致。')
     check(row.first==null||row.first===dates[0],'工具首次记录与日期不一致。')
     row.activeDays=dates.length
     if(dates.length)row.first=dates[0]
     rows.push([row.name,clean])
   }
   check(matched===Object.keys(v.harnessDays).length,'工具逐日表中有未列入 Harness 榜的名称。')
   if(rows.length)data.harnessDays=Object.fromEntries(rows)
   const complete=rows.length===harness.length&&add(harness)===total
   if(!complete&&!calendar&&!v.months)data.partial=true
   if(complete&&(!calendar||!Object.keys(calendar).length))calendar=daily
   if(calendar)for(const [d,n] of Object.entries(daily)){
     check(complete?n===calendar[d]:n<=calendar[d],'工具逐日表与全局日历冲突。')
   }
 }
 const days=zeros((Date.UTC(year+1,0,1)-Date.UTC(year,0,1))/86400000)
 let months=zeros(12),hasDays=false,hasMonths=false
 let peakDate=null,peakValue=null,peakMonth=-1,monthHigh=null,count=null,streak=null
 if(calendar!=null&&Object.keys(calendar).length){
   check(typeof calendar==='object'&&!Array.isArray(calendar),'days 请用日期到整数的映射。')
   data.days={}
   for(const [d,n] of Object.entries(calendar)){
     check(date(d),'逐日数据存在错误日期或超出统计范围。')
     days[dayIndex(d)]=amount(n,total)
     months[Number(d.slice(5,7))-1]+=n
     if(n)data.days[d]=n
   }
   check(sum(days)===total,'逐日用量和总量不一致。缺少完整明细时，请只给峰值。')
   hasDays=hasMonths=true
   peakValue=Math.max(...days);peakDate=dayOfYear(year,days.indexOf(peakValue))
   count=days.filter(Boolean).length;streak=0
   let run=0
   for(const n of days){run=n?run+1:0;streak=Math.max(streak,run)}
   if(v.activeDays!=null)check(v.activeDays===count,'活跃天数与逐日记录不一致。')
   if(v.streak!=null)check(v.streak===streak,'连续天数与逐日记录不一致。')
 }else{
   count=data.activeDays=num(v.activeDays,limit,'活跃天数')
   streak=data.streak=num(v.streak,count??limit,'最长连续天数')
 }
 if(v.months!=null){
   check(Array.isArray(v.months)&&v.months.length===12&&v.months.every((n,i)=>natural(n,total)&&(i<monthLimit||!n))&&sum(v.months)===total,'请核对 12 个月的非负整数用量、截止日与年度总量。')
   if(hasDays)check(months.every((n,i)=>v.months[i]===n),'月度与逐日数据不一致。')
   else data.months=months=[...v.months]
   hasMonths=true
 }
 if(hasMonths){monthHigh=Math.max(...months);peakMonth=months.indexOf(monthHigh)}
 if(v.peakDay!=null){
   check(Array.isArray(v.peakDay)&&v.peakDay.length===2&&date(v.peakDay[0])&&natural(v.peakDay[1],total)&&v.peakDay[1]>0,'单日最高格式应为 [日期, 用量]。')
   const [d,n]=v.peakDay
   check(!hasDays||(days[dayIndex(d)]===peakValue&&peakValue===n),'最高日与逐日数据不一致。')
   check(!hasMonths||months[Number(d.slice(5,7))-1]>=n,'最高日用量超过当月用量。')
   if(!hasDays){data.peakDay=[d,n];peakDate=d;peakValue=n}
 }
 if(v.peakMonth!=null){
   const a=v.peakMonth
   check(Array.isArray(a)&&a.length===2&&natural(a[0],monthLimit)&&a[0]>0&&natural(a[1],total)&&a[1]>0,'单月最高格式应为 [月份数字, 用量]。')
   check(!hasMonths||(months[a[0]-1]===a[1]&&a[1]===monthHigh),'最高月与各月用量不一致。')
   if(!hasMonths){data.peakMonth=[...a];peakMonth=a[0]-1;monthHigh=a[1]}
 }
 check(peakValue==null||monthHigh==null||peakValue<=monthHigh,'最高日用量不能大于最高月。')
 const row=r=>({...r,total:r.tokens})
 const ranks=harness.map(row),agents=roles.map(row),allModels=models.map(row)
 return {data,total,cache,year,through,kind:data.sample?'demo':'local',partial:data.partial,
  children:data.children,ranks,main:ranks[0],agents,models:allModels,topModel:allModels[0],
  knownModels:add(models),knownAgents:add(roles),hasDays,hasMonths,days,months,
  peakDate,peakValue,peakMonth,monthHigh,count,streak}
}
export const nice=n=>n==null?'—':short(n)
export function peaks(s){
 return [
  {label:'单日最高',name:s.peakDate?Number(s.peakDate.slice(5,7))+'月'+Number(s.peakDate.slice(8))+'日':'暂无',amount:nice(s.peakValue)},
  {label:'单月最高',name:s.peakMonth<0?'暂无':(s.peakMonth+1)+'月',amount:nice(s.monthHigh)}
 ]
}
export const known=n=>n||'—'
export function dayScope(s){
 if(s.hasDays||!s.data.harnessDays)return ''
 const covered=sum(Object.values(s.data.harnessDays).flatMap(row=>Object.values(row)))
 return covered>0&&covered<s.total?'逐日覆盖 '+percent(covered,s.total):''
}
export function formatNote(s){
 const cache=s.cache===null?'缓存口径未知':s.cache?'含缓存':'不含缓存'
 const cover=(t,a,n)=>t+(a.length?(a.some(r=>r.total!=null)?'覆盖 '+percent(n,s.total):'用量未知'):'未识别')
 return [cache,dayScope(s)||(s.partial?'部分记录':''),cover('模型',s.models,s.knownModels),cover('角色',s.agents,s.knownAgents),s.masked?'已隐藏型号':''].filter(Boolean).join('  ·  ')
}
export function label(s){
 return s.year+'  /  '+(s.kind==='demo'?'虚构示例  ·  ':'')+(s.through.endsWith('12-31')?'全年':'截至 '+s.through.slice(5).replace('-','.'))
}
export function dates(s){
 const lines=[]
 if(s.count!=null)lines.push(s.count+' 天有用量')
 if(s.streak!=null)lines.push('最长连续 '+s.streak+' 天')
 return lines.join('    ·    ')||'可识别用量  ·  '+s.total.toLocaleString('en-US')+' Token'
}
export function compactText(s){
 const p=peaks(s)
 return [label(s),nice(s.total)+' Token',...p.filter(r=>r.amount!=='—').map(r=>r.label+' '+r.name+' '+r.amount),
 ...[[s.ranks,'款 Harness'],[s.agents,'种 Agent 角色'],[s.models,'款模型']].filter(([a])=>a.length).map(([a,n])=>a.length+' '+n+(a[0].total==null?'':' · '+a[0].name+' 第一')),
 formatNote(s)].join('  /  ')
}
