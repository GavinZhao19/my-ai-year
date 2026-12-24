import path from 'node:path'
import { num,usage,weight } from './collect.mjs'
import { readSmall,readRecords } from './io.mjs'
import { BUCKETS,newFields } from '../shared/report.mjs'

function group(sink,id) {
  sink.groups??=new Map()
  if (!sink.groups.has(id)) sink.groups.set(id,{calls:new Map(),turns:new Map(),runs:new Map()})
  return sink.groups.get(id)
}
const amount=items=>items.reduce((total,item)=>total+weight(item.fields),0)
const qwenUsage=u=>usage(u.inputTokens,num(u.outputTokens)+num(u.thoughtsTokens),u.cachedTokens,0,true)
function merge(items){
  const fields=newFields()
  for(const x of items)for(const k of BUCKETS)fields[k]+=x[k]
  return fields
}
function keepLatest(map,id,event,sink){
  const old=map.get(id)
  if(old)sink.stats.removed++
  if(!old || weight(old.fields)<=weight(event.fields))map.set(id,event)
}

export async function readQwen(file,sink) {
  const history=path.basename(file)==='usage_record.jsonl'
  let n=0
  await readRecords(file,null,row=>{
    const session=row?.sessionId
    if (!session && history) return
    const id=session||path.basename(file)
    const g=group(sink,id)
    if (!history) {
      const u=row.usage||row
      if (u.inputTokens==null && u.outputTokens==null) return
      const key=row.id||row.requestExecutionId||file+'-'+(++n)
      keepLatest(g.calls,key,{time:row.timestamp,fields:qwenUsage(u),model:row.model??row.modelName??u.model},sink)
      return
    }
    if (!row.models || !row.timestamp) return
    const fields=merge(Object.values(row.models).filter(Boolean).map(qwenUsage))
    if (!weight(fields))return
    const parts=Object.entries(row.models).filter(([,v])=>v).map(([key,v])=>[key,weight(qwenUsage(v))])
    const entry={time:row.timestamp,start:row.startTime||0,fields,precise:false,parts}
    if (row.runScoped && row.startTime) {
      keepLatest(g.runs,row.startTime,entry,sink)
    } else {
      if (g.whole) sink.stats.removed++
      if (!g.whole || g.whole.time<=entry.time) g.whole=entry
    }
  },sink.stats)
}

export async function readGrok(file,sink) {
  if (path.basename(file)==='usage.json') {
    const data=readSmall(file)
    const session=data.sessionId||path.basename(path.dirname(file))
    const g=group(sink,session)
    for(const t of data.turns||[]) {
      if (!t?.endedAt) continue
      const fields=usage(t.inputTokens,t.outputTokens,t.cachedReadTokens,t.cacheCreationTokens,true)
      if (!weight(fields))continue
      keepLatest(g.turns,t.turnId||t.endedAt,{time:t.endedAt,fields,model:t.model??t.modelId},sink)
    }
    return
  }
  let n=0
  await readRecords(file,b=>b.includes('"shell.turn.inference_done"'),r=>{
    if(r?.msg!=='shell.turn.inference_done'||!r.ctx||!r.ts)return
    const m=r.ctx
    const fields=usage(m.prompt_tokens,m.completion_tokens,m.cached_prompt_tokens,0,true)
    if (!weight(fields)) return
    const g=group(sink,r.sid||'unattributed')
    keepLatest(g.calls,r.request_id||m.request_id||++n,{time:r.ts,fields,model:m.model??r.model},sink)
  },sink.stats)
}

// Reconcile before filtering dates so a summary cannot move known calls into a new year.
export function finishGroups(sink) {
  for (const [session,g] of sink.groups||[]) {
    const calls=[...g.calls.values()]
    if (sink.stats.id==='grok') {
      const turns=[...g.turns.values()]
      // One representation per session. Prefer the finer-grained log for equal totals.
      const chosen=amount(turns)>amount(calls)?turns:calls
      sink.stats.removed+=turns.length+calls.length-chosen.length
      for(const event of chosen)sink.put({...event,session})
      continue
    }
    for(const event of calls)sink.put({...event,session})
    const summaries=g.whole?[g.whole]:[]
    let end=g.whole?.time??0
    for(const run of [...g.runs.values()].sort((a,b)=>a.start-b.start)){
      if(run.start<end) {sink.stats.removed++;continue}
      summaries.push(run)
      end=run.time
    }
    // Older Qwen releases save a cumulative summary on exit. If calls are present,
    // retain their timestamps and add at most the uncovered balance without a time.
    let known=merge(calls.map(x=>x.fields))
    for(const item of summaries) {
      const paid=weight(known), due=weight(item.fields)
      const delta=Object.fromEntries(BUCKETS.map(k=>[k,item.fields[k]-known[k]]))
      const consistent=Object.values(delta).every(x=>x>=0)
      if(paid>=due){
        sink.stats.removed++
        const rest=Object.fromEntries(BUCKETS.map(k=>[k,-delta[k]]))
        known=Object.values(rest).every(x=>x>=0)?rest:{...newFields(),other:paid-due}
      } else {
        const fields=consistent?delta:{...newFields(),other:due-paid}
        sink.put({...item,session,fields,parts:paid?undefined:item.parts})
        known=newFields()
      }
    }
  }
  delete sink.groups
}
