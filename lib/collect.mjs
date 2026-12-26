import { HOUR_CUT, pad, later, validDate } from '../shared/catalog.mjs'
import { BUCKETS, emptySource } from '../shared/report.mjs'
import { modelKey } from '../shared/models.mjs'

function dateFromTime(time) {
  if (time instanceof Date) return time
  let t=time
  if (typeof t==='string' && /^\d{10,16}$/.test(t)) t=Number(t)
  if (typeof t==='number' && t>0 && t<1e11) t*=1000
  if (typeof t==='number' && t>=1e15) t=Math.floor(t/1000)
  if (!t) return null
  const d=new Date(t)
  return Number.isFinite(+d)?d:null
}
export function clock(zone) {
  const here = Intl.DateTimeFormat().resolvedOptions().timeZone
  const fmt = new Intl.DateTimeFormat('en-GB',{timeZone:zone, year:'numeric', month:'2-digit',
    day:'2-digit', hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
  return time => {
    const d=dateFromTime(time)
    if (!d || !Number.isFinite(+d)) return null
    if (zone===here) return [d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()), d.getHours(), d.getMinutes()]
    const p = Object.fromEntries(fmt.formatToParts(d).map(o=>[o.type,o.value]))
    return [p.year+'-'+p.month+'-'+p.day, +p.hour, +p.minute]
  }
}
export const num = n => Number.isSafeInteger(n) && n>=0 ? n : 0
export function usage(input, output, read, write, includesCache=false) {
  let i=num(input), r=num(read), w=num(write)
  if (includesCache) {
    r=Math.min(r,i)
    w=Math.min(w,i-r)
    i-=r+w
  }
  return {input:i, read:r, write:w, output:num(output), other:0}
}
export const weight = u => u.input + u.output + u.read + u.write + u.other

function addModels(source,parts,limit) {
  let sum=0
  const chosen=[]
  for (const [raw,n] of parts) {
    const name=modelKey(raw)
    if (!name||!num(n)) continue
    sum+=n
    if (sum>limit) return
    chosen.push([name,n])
  }
  for (const [name,n] of chosen)source.models[name]=(source.models[name]||0)+n
}

// Only counts, calendar information and recognized model names leave the scanner.
export class Collector {
  constructor(id, options) {
    this.options=options
    this.stats=emptySource(id)
    this.seen=new Map()
  }
  put({time,session,key,fields,model,parts,agent,skill,precise=true}) {
    if (!fields) return
    const dateOnly=typeof time==='string' && /^\d{4}-\d{2}-\d{2}$/.test(time)
    const stamp=dateOnly?null:dateFromTime(time)
    if(stamp && this.options.until!=null && +stamp>this.options.until)return
    const dt=dateOnly?[time,0,0]:this.options.toLocal(stamp)
    if (!dt) { this.stats.invalid++; return }
    const [date,hour,minute]=dt
    if (date.slice(0,4)!==String(this.options.year) || date>this.options.through) return
    if (dateOnly && !validDate(date,this.options.year)) { this.stats.invalid++; return }
    const total=weight(fields)
    if (!total) { this.stats.unmetered++; return }
    if (!Number.isSafeInteger(total) || total<0) { this.stats.invalid++; return }
    // Anonymous rows and client-supplied IDs must never share a key.
    const id=key == null || key === '' ? Symbol() : key
    const prev=this.seen.get(id)
    if (prev) {
      this.stats.removed++
      // A streamed reply may be written several times with a progressively larger usage.
      if (prev.total>=total) {
        prev.agent??=agent;prev.skill??=skill
        if (prev.total===total && !prev.model && !prev.parts) {prev.model=modelKey(model);prev.parts=parts}
        return
      }
    }
    this.seen.set(id,{date,hour,minute,fields,session,total,agent:agent??prev?.agent,skill:skill??prev?.skill,model:modelKey(model)||prev?.model,parts,precise:precise&&!dateOnly})
  }
  finish() {
    const s=this.stats, active=new Set(), nights=new Set()
    const kids=new Set(),skills=new Set()
    this.options.skillIds??=new Map()
    for (const item of this.seen.values()) {
      const {date,hour,minute,fields,session,total,precise}=item
      if (session) active.add(session)
      const a=item.agent||this.threads?.get(session)
      if(a){
        s.roles[a.role]=(s.roles[a.role]||0)+total
        if(a.child)kids.add(a.child)
      }
      if(typeof item.skill==='string'&&item.skill.trim()&&item.skill.length<256){
        const ids=this.options.skillIds,key=item.skill.trim().toLowerCase()
        if(!ids.has(key))ids.set(key,ids.size+1)
        skills.add(ids.get(key))
      }
      s.events++
      s.days[date]=(s.days[date]||0)+total
      for (const k of BUCKETS) s.fields[k]+=fields[k]
      if (item.parts) addModels(s,item.parts,total)
      else if (item.model) s.models[item.model]=(s.models[item.model]||0)+total
      if (!precise) continue
      s.hours[hour]+=total
      if (hour<HOUR_CUT) nights.add(date)
      s.latest=later(s.latest, {date,time:pad(hour)+':'+pad(minute)})
    }
    s.children=kids.size
    s.skills=[...skills].sort((a,b)=>a-b)
    s.midnights=[...nights].sort()
    s.sessions=active.size
    this.seen.clear()
    return s
  }
}
