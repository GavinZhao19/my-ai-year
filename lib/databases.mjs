import { createHash } from 'node:crypto'
import * as zlib from 'node:zlib'
import { usage, weight, num } from './collect.mjs'
import { openCodeEvent, putOpenClaw } from './logs.mjs'

const parse = s => { try { return JSON.parse(s) } catch { return null } }
function tables(db) {
  return new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r=>r.name))
}
function columns(db,name) {
  return new Set(db.prepare('PRAGMA table_info('+name+')').all().map(r=>r.name))
}

// Read only usage counters, timing and the bounded model tag from each generation.
function uint(bytes,cursor) {
  let n=0
  for (let shift=0;shift<70 && cursor.i<bytes.length;shift+=7) {
    const b=bytes[cursor.i++]
    n+=(b&127)*2**shift
    if (!(b&128)) return n
  }
  throw new Error('Bad varint')
}
function* selected(bytes,want) {
  if (!(bytes instanceof Uint8Array)) return
  const at={i:0}
  while (at.i<bytes.length) {
    const tag=uint(bytes,at), n=Math.floor(tag/8), wire=tag%8
    if (!n) throw new Error('Bad tag')
    if (wire===0) {
      const value=uint(bytes,at)
      if (want.includes(n)) yield [n,value]
    } else if (wire===2) {
      const len=uint(bytes,at)
      if (at.i+len>bytes.length) throw new Error('Short field')
      if (want.includes(n)) yield [n,bytes.subarray(at.i,at.i+len)]
      at.i+=len
    } else if (wire===1 || wire===5) at.i+=wire===1?8:4
    else throw new Error('Unsupported wire type')
  }
}
function valueAt(buf,...keys) {
  for (const key of keys) buf=selected(buf,[key]).next().value?.[1]
  return buf
}
// Generation field 4 and step metadata field 9 use the same usage message.
function agUsage(bytes) {
  const values=Object.fromEntries(selected(bytes,[2,3,4,5,7,9,10]))
  const {2:input,3:out,4:extra,5:read,7:id,9:thought,10:reply}=values
  const request=id instanceof Uint8Array && id.length
    ? createHash('sha256').update(id).digest('base64url') : null
  const output=reply==null ? Math.max(num(out),num(thought)) : num(reply)+num(thought)
  const fields=usage(input,output,read)
  const counters=[input,out,extra,read,thought,reply]
  const complete=request && fields.input+fields.read>0 && fields.output>0 && !extra &&
    counters.every(v=>v==null || num(v)===v) && Number.isSafeInteger(weight(fields)) &&
    (out==null || reply==null || out===output)
  return {request,fields,complete,counts:counters.map(num).join(':')}
}

function antigravity(db,sink) {
  const session=Symbol(), fallback=new Map(), candidates=[], local=new Set()
  const {blocked,anonymous,stepsOnly}=sink.ag??={blocked:new Set(),anonymous:new Set(),stepsOnly:new Map()}
  // A generation in a later database supersedes a provisional step, including its
  // attribution and time. Conflicting step copies also disqualify a supplement.
  function excludeStep(request) {
    blocked.add(request)
    const step=stepsOnly.get(request)
    if (!step) return
    stepsOnly.delete(request)
    sink.seen.delete(step.key)
    sink.stats.stepOnlyCount--
    sink.stats.stepOnlyTokens-=step.total
  }
  const steps=columns(db,'steps')
  if (steps.has('idx') && steps.has('metadata')) {
    for (const step of db.prepare('SELECT idx,metadata FROM steps WHERE length(metadata) < 16777216').iterate()) {
      try {
        const time=num(valueAt(step.metadata,1,1))
        if (!time) continue
        fallback.set(step.idx,time)
        for (const [,bytes] of selected(step.metadata,[9])) {
          const u=agUsage(bytes)
          if (u.complete && !blocked.has(u.request)) candidates.push({...u,time})
        }
      } catch { /* optional metadata */ }
    }
  }
  const gen=columns(db,'gen_metadata')
  const rows=gen.has('idx') && gen.has('data')
    ? db.prepare('SELECT idx,data FROM gen_metadata WHERE data IS NOT NULL AND length(data)<33554432').iterate() : []
  let hasAnonymous=false
  for (const row of rows) {
    try {
      let timestamp=0, index=0
      for (const [,packed] of selected(row.data,[2])) {
        const pos={i:0}
        while (!timestamp && pos.i<packed.length) timestamp=fallback.get(uint(packed,pos))
        if (timestamp) break
      }
      for (const [,record] of selected(row.data,[1])) {
        const time=num(valueAt(record,9,4,1)) || timestamp
        const {request,fields,counts}=agUsage(valueAt(record,4))
        const label=valueAt(record,19)
        const model=label instanceof Uint8Array && label.length<=100?Buffer.from(label).toString('utf8'):undefined
        if (weight(fields)>0) {
          // A copied request can move to a different row or slot. Without an ID,
          // require identical bytes, resolved time and position as before.
          const key=request ? 'gen:'+request+':'+sink.options.toLocal(time)?.[0]+':'+counts :
            'raw:'+createHash('sha256').update(`${time}:${row.idx}:${index}:`).update(record).digest('base64url')
          const previous=sink.seen.get(key), removed=sink.stats.removed
          sink.put({time,session,key,fields,model})
          // Only a generation inside the reporting interval can claim a step or a replay.
          if (previous ? sink.stats.removed>removed : sink.seen.has(key)) {
            if (request) excludeStep(request)
            else { anonymous.add(time+':'+counts); hasAnonymous=true }
            if (previous && previous.session!==session && !local.has(key)) {
              sink.stats.replayCount++
              sink.stats.replayTokens+=previous.total
            }
            local.add(key)
          }
        }
        index++
      }
    } catch { sink.stats.invalid++ }
  }
  // An anonymous generation with the same second and counters makes a step
  // ambiguous. Do not use this weaker match to deduplicate generations.
  if (hasAnonymous) for (const [request,step] of stepsOnly) {
    if ([...step.signatures].some(k=>anonymous.has(k))) excludeStep(request)
  }
  for (const {request,fields,counts,time} of candidates) {
    if (blocked.has(request)) continue
    const key=Symbol()
    sink.put({time,session,key,fields})
    const accepted=sink.seen.get(key)
    if (!accepted) continue
    const signature=time+':'+counts, prior=stepsOnly.get(request)
    if (anonymous.has(signature) || (prior && (prior.date!==accepted.date || prior.counts!==counts))) {
      sink.seen.delete(key)
      excludeStep(request)
      continue
    }
    if (prior) {
      sink.seen.delete(key)
      prior.signatures.add(signature)
      continue
    }
    stepsOnly.set(request,{key,date:accepted.date,total:accepted.total,counts,signatures:new Set([signature])})
    sink.stats.stepOnlyCount++
    sink.stats.stepOnlyTokens+=accepted.total
  }
}

function hermes(db,sink) {
  const t=tables(db)
  const main=new Map(), parts=new Map(), covered=new Set()
  const pick=(table,whitelist)=>{
    const c=columns(db,table)
    const list=whitelist.split(' ').filter(k=>c.has(k))
    return db.prepare('SELECT '+list.join(',')+' FROM '+table).iterate()
  }
  const counts='input_tokens output_tokens cache_read_tokens cache_write_tokens'
  const extract=r=>usage(r.input_tokens,r.output_tokens,r.cache_read_tokens,r.cache_write_tokens)
  if (t.has('sessions')) {
    for (const r of pick('sessions','id started_at model '+counts)) main.set(r.id,r)
  }
  for (const table of ['session_model_usage_v21','session_model_usage']) {
    if (!t.has(table)) continue
    for (const r of pick(table,'session_id task model billing_provider first_seen last_seen '+counts)) {
      const session=r.session_id, time=r.first_seen || main.get(session)?.started_at || r.last_seen
      const fields=extract(r)
      if (!time || !weight(fields)) continue
      const key=[session,r.model,r.billing_provider,r.task||'main'].join('|')
      parts.set(key,{key,session,time,fields,precise:false,model:r.model})
      if (!r.task || ['main','main_loop','chat'].includes(r.task)) covered.add(session)
    }
  }
  for (const r of parts.values()) sink.put(r)
  for (const [session,r] of main) {
    if (!covered.has(session)) sink.put({session,key:session,time:r.started_at,fields:extract(r),precise:false,model:r.model})
  }
}
function openCode(db,sink) {
  for (const table of ['session_message','message']) {
    const c=columns(db,table)
    if (!c.has('data')) continue
    const cols=['id','session_id','time_created','data'].filter(k=>c.has(k))
    const typed=table==='session_message' && c.has('type')
    const query='SELECT '+cols.join(',')+' FROM '+table+(typed?" WHERE type='assistant'":'')
    for (const r of db.prepare(query).iterate()) {
      const m=parse(r.data)
      if (!m || typeof m!=='object' || Array.isArray(m)) { sink.stats.invalid++; continue }
      if (typed) m.role??='assistant'
      const event=openCodeEvent(m,r.session_id,r.time_created,r.id)
      if (!event) continue
      // QwenWork's legacy JSONL adapter uses the same request/message ID namespace.
      if (sink.stats.id==='qwenwork' && (m.id || r.id)) {
        const key='m:'+(m.id || r.id)
        event.key=sink.seen.has(key) ? key : sink.qwenworkMessages?.get(key) ?? key
      }
      sink.put(event)
    }
  }
}
function openClaw(db,sink) {
  const c=columns(db,'transcript_events')
  if (!c.size) return
  const cols=['event_json','event_zstd'].filter(k=>c.has(k))
  if (!cols.length) return
  if (c.has('created_at')) cols.push('created_at')
  const sql='SELECT session_id,'+cols.join(',')+' FROM transcript_events'
  for (const r of db.prepare(sql).iterate()) {
    try {
      const raw=r.event_json || zlib.zstdDecompressSync(r.event_zstd,{maxOutputLength:32*1024*1024}).toString()
      putOpenClaw(sink,JSON.parse(raw),r.session_id,r)
    } catch { sink.stats.invalid++ }
  }
}
function qoder(db,sink) {
  const isWork=sink.stats.id==='qoderwork'
  const query=isWork ?
    "SELECT message_id as id, chat_id as session, created_at as time, metadata as info FROM messages WHERE role='assistant'" :
    "SELECT id,session_id AS session,gmt_create AS time,token_info AS info FROM chat_message WHERE token_info IS NOT NULL AND token_info!=''"
  for (const r of db.prepare(query).iterate()) {
    const u=parse(r.info)
    if (!u) { sink.stats.invalid++; continue }
    const fields=isWork ? usage(u.inputTokens,u.outputTokens) : usage(u.prompt_tokens,u.completion_tokens,u.cached_tokens,0,true)
    sink.put({time:r.time,session:r.session,key:r.id,fields,model:u.model??u.model_id??u.modelId})
  }
}
function zcode(db,sink) {
  const extra=['model','model_id','model_name'].filter(name=>columns(db,'model_usage').has(name))
  const projection=['id','session_id','started_at','completed_at','input_tokens','output_tokens','cache_read_input_tokens','cache_creation_input_tokens',...extra].join(',')
  for (const r of db.prepare('SELECT '+projection+' FROM model_usage').iterate()) {
    sink.put({session:r.session_id,key:r.id,time:r.completed_at || r.started_at,model:r.model??r.model_name??r.model_id,
      fields:usage(r.input_tokens,r.output_tokens,r.cache_read_input_tokens,r.cache_creation_input_tokens,true)})
  }
}
function minimax(db,sink) {
  const columns='id, session_id, ts, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens'
  for(const r of db.prepare('SELECT '+columns+' FROM local_runtime_token_usage').iterate()){
    sink.put({session:r.session_id,key:r.id,time:r.ts,
      fields:usage(r.input_tokens,r.output_tokens,r.cache_read_tokens,r.cache_write_tokens)})
  }
}

export async function readDatabase(file,sink) {
  const {DatabaseSync}=await import('node:sqlite')
  const connection=new DatabaseSync(file,{readOnly:true,allowExtension:false})
  // Some node:sqlite iterators do not keep their prepared statement alive
  // during GC (observed on Node 23.10). Pin statements for this file only.
  const statements=[]
  const db={prepare(sql){
    const statement=connection.prepare(sql)
    statements.push(statement)
    return statement
  }}
  try {
    connection.exec('PRAGMA query_only = ON; PRAGMA trusted_schema = OFF; PRAGMA busy_timeout = 500')
    const id=sink.stats.id
    if (id==='antigravity') antigravity(db,sink)
    else if (id==='hermes') hermes(db,sink)
    else if (id==='qoderwork' || id==='qoder') qoder(db,sink)
    else if (id==='opencode'||id==='mimocode'||id==='qwenwork') openCode(db,sink)
    else if (id==='openclaw') openClaw(db,sink)
    else if (id==='zcode') zcode(db,sink)
    else if (id==='minimax') minimax(db,sink)
  } finally {
    connection.close()
    statements.length=0
  }
}
