import {roleFor} from '../shared/roles.mjs'
import {createHash} from 'node:crypto'
import path from 'node:path'
import { num, usage, weight } from './collect.mjs'
import { readRecords, readSmall } from './io.mjs'

function chatUsage(id, r, session) {
  const msg=r.message ?? {}
  if (r.type!=='assistant' && msg.role!=='assistant') return
  if (id==='qwenwork') {
    // Desktop project logs also carry unmetered streamed fragments. Never infer usage
    // from their text or from the account balance. Cache reads overlap input here.
    const u=msg.usage
    if(r.type!=='assistant'||(msg.role&&msg.role!=='assistant')||!u) return
    const key=u.request_id||msg.id||r.uuid
    if(!key) return
    return {session,time:r.timestamp,key:'m:'+key,model:msg.model,
      fields:usage(u.input_tokens,u.output_tokens,u.cache_read_input_tokens,u.cache_creation_input_tokens,true)}
  }
  const provider=r.providerData ?? msg.providerData ?? {}
  const u=msg.usage ?? provider.rawUsage ?? provider.usage ?? r.usage
  if (!u) return
  const isQoder=id.startsWith('qoder')
  const request=u.request_id || r.requestId || provider.messageId
  const key=isQoder && request ? request : (msg.id || request || r.uuid)
  const read=u.cache_read_input_tokens ?? u.cached_tokens ?? u.prompt_tokens_details?.cached_tokens ?? u.cachedTokens ?? u.cacheRead
  const write=u.cache_creation_input_tokens ?? u.cache_write_input_tokens ?? u.cacheWrite
  const input=u.input_tokens ?? u.prompt_tokens ?? u.inputTokens ?? u.input
  const output=u.output_tokens ?? u.completion_tokens ?? u.outputTokens ?? u.output
  const inclusive=isQoder || u.prompt_tokens!=null || u.inputTokens!=null
  return {
    session,time:r.timestamp || msg.timestamp || r.time, key:key ? 'm:'+key : null,
    model:msg.model ?? provider.model ?? r.model ?? u.model,
    fields:usage(input,output,read,write,inclusive)
  }
}

export function piEvent(r,session) {
  const m=r?.message ?? r
  const u=m.usage
  if (m.role!=='assistant' || !u || r.type==='child_usage_attributed') return
  const key=r.id || m.id || m.responseId
  const time=r.timestamp || m.timestamp
  const fields=usage(u.input??u.input_tokens,u.output??u.output_tokens,u.cacheRead??u.cache_read_input_tokens,u.cacheWrite??u.cache_creation_input_tokens)
  return {session, time, key:session+':'+(key||[time,weight(fields)].join('/')),fields,model:m.model??m.modelId}
}

// A message can move between OpenClaw's SQLite transcript and JSONL with a new
// envelope ID. Compare the actual message and resolved time when either ID is missing.
function clawSignature(message,session,time) {
  const {id,responseId,timestamp,...payload}=message
  const t=typeof time==='string' && !/^\d{10,16}$/.test(time) ? Date.parse(time) : Number(time)
  const ms=t<1e11?t*1000:t>=1e15?t/1000:t
  return createHash('sha256').update(JSON.stringify([session,ms,payload])).digest('base64url')
}
export function putOpenClaw(sink,r,session,row) {
  const event=piEvent(r,session)
  if (!event || !weight(event.fields)) return
  event.time ||= row?.created_at
  const message=r.message??r
  const id=message.id || message.responseId || r.id
  const key=id ? JSON.stringify([session,id]) : Symbol()
  const known=sink.seen.has(key), removed=sink.stats.removed
  sink.put({...event,key})
  if (!sink.seen.has(key) || (!row && !sink.clawCopies)) return

  // Discovery visits SQLite first. Count each identified message only once per store.
  const copies=sink.clawCopies??=new Map()
  let group
  if (known) {
    if (row || removed===sink.stats.removed) return
    group=copies.get(key)
    if (!group) return
    copies.delete(key)
  } else {
    const signature=clawSignature(message,session,event.time)
    group=copies.get(signature)
    if (!group) {
      if (!row) return
      group={db:0,log:0,ids:0,anonymous:[],paired:[]}
      copies.set(signature,group)
    }
    if (id) {
      group.ids++
      if (row) copies.set(key,group)
    } else group.anonymous.push(key)
  }
  if (row) { group.db++; return }
  group.log++
  // Keep at least the larger number of copies from either store and all distinct IDs.
  // A later exact match can free an anonymous copy that was paired provisionally.
  const needed=Math.max(0,group.db-group.ids,group.log-group.ids)
  if (group.anonymous.length>needed) {
    const k=group.anonymous.pop()
    group.paired.push([k,sink.seen.get(k)])
    sink.seen.delete(k)
    sink.stats.removed++
  } else if (group.anonymous.length<needed) {
    const [k,entry]=group.paired.pop()
    sink.seen.set(k,entry)
    group.anonymous.push(k)
    sink.stats.removed--
  }
}

export function openCodeEvent(m,session,created,id) {
  if (m.role!=='assistant' || !m.tokens) return
  const u=m.tokens
  session=m.sessionID || m.sessionId || session
  const message=m.id || id
  return {session, time:m.time?.created || created, key:message ? JSON.stringify([session,message]) : null,
    model:m.modelID??m.modelId??m.model,
    fields:usage(u.input,num(u.output)+num(u.reasoning),u.cache?.read,u.cache?.write)}
}

function kimiEvent(r,session,seq) {
  if (r.type==='usage.record' && r.usage) {
    const u=r.usage
    return {session,time:r.time,key:r.id || session+':'+seq,model:r.model??u.model,fields:usage(u.inputOther,u.output,u.inputCacheRead,u.inputCacheCreation)}
  }
  let e=r.message ?? r
  for (let depth=0;depth<8 && e?.type==='SubagentEvent';depth++) e=e.payload?.event
  const u=e?.payload?.token_usage
  if (e?.type!=='StatusUpdate' || !u) return
  return {session,time:r.timestamp || r.time,key:r.id || session+':'+seq,model:e.payload.model??u.model,fields:usage(u.input_other,u.output,u.input_cache_read,u.input_cache_creation)}
}

function geminiEvent(m,session) {
  const u=m.tokens
  if (!u || m.type==='user') return
  const fields=usage(u.input,num(u.output)+num(u.thoughts)+num(u.tool),u.cached,0,true)
  // Some CLI releases already include tools or thought tokens in their total.
  if (num(u.total) && u.total>=num(u.input)) fields.output=u.total-num(u.input)
  return {session, time:m.timestamp,key:m.id || null,fields,model:m.model??m.modelId}
}
function copilotEvent(r,session) {
  const x=r.data ?? r
  if (r.type!=='session.shutdown' || !x.modelMetrics) return
  const parts=Object.entries(x.modelMetrics).map(([key,m])=>[key,num(m?.usage?.outputTokens ?? m?.outputTokens)])
  const output=parts.reduce((n,[,v])=>n+v,0)
  return {session, key:session, time:r.timestamp || x.sessionStartTime, fields:usage(0,output),precise:false,parts}
}
const standardFilter=buf=>buf.includes('"usage"') || buf.includes('"rawUsage"') || buf.includes('"type":"session"') || buf.includes('"type": "session"')

export async function readLog(file,sink) {
  const id=sink.stats.id
  if (id==='openharness') {
    const data=readSmall(file,128*1024*1024)
    const raw=data?.session_id
    const session=typeof raw==='string' ? raw.trim() : Number.isSafeInteger(raw) ? String(raw) : ''
    if (!session || !Number.isFinite(data.created_at)) { sink.stats.invalid++; return }
    // Collector retains the largest cumulative snapshot per session. Creation
    // determines the local day only, never a call hour or a latest-call time.
    sink.put({session,key:session,time:data.created_at,precise:false,model:data.model,
      fields:usage(data.usage?.input_tokens,data.usage?.output_tokens)})
    return
  }
  let sid=path.basename(file).split('.')[0], seq=0
  if (['deepseek_harness','musecode','kimicode','copilot_cli'].includes(id)) sid=path.dirname(file)
  if (id==='gemini') {
    const data=readSmall(file,128*1024*1024)
    for (const m of data.messages || []) {
      const event=geminiEvent(m,data.sessionId || sid)
      if (event) sink.put(event)
    }
    return
  }
  if (id==='opencode' || id==='mimocode') {
    const m=readSmall(file)
    const event=openCodeEvent(m,path.basename(path.dirname(file)),null,sid)
    if (event) sink.put(event)
    return
  }
  if (id.startsWith('qodercli') && file.split(path.sep).some((part,i,parts)=>
    part==='logs' && ['.qoder','.qoder-cn'].includes(parts[i-1]))) {
    // Some CLI/ephemeral sessions only write completion metrics. Reuse the
    // same request key as project files, never count starts or estimates.
    await readRecords(file,buf=>buf.includes('model.response.completed'),r=>{
      if (r?.type!=='model.response.completed' || typeof r.request_id!=='string' || !r.request_id || !r.data) return
      const u=r.data
      if (!num(u.input_tokens)&&!num(u.output_tokens)) return
      sink.put({time:r.ts, key:'m:'+r.request_id,model:u.model,
        fields:usage(u.input_tokens,u.output_tokens,u.cache_read_input_tokens,u.cache_creation_input_tokens,true)})
    },sink.stats)
    return
  }
  let metaType
  if((id==='claude'||id.startsWith('qoder'))&&file.endsWith('.jsonl')&&path.basename(path.dirname(file))==='subagents'){
    try{metaType=readSmall(file.slice(0,-6)+'.meta.json',1024*1024).agentType}catch{}
  }
  const all=['kimicode','copilot_cli'].includes(id)
  await readRecords(file,all?null:standardFilter,r=>{
    if (!r || typeof r!=='object') return
    seq++
    if (r.type==='session' && r.id) { sid=r.id; return }
    const session=r.sessionId || r.session_id || sid
    let event
    if (id==='openclaw') return putOpenClaw(sink,r,session)
    if (['pi','prime_agent'].includes(id)) {
      event=piEvent(r,session)
    } else if (id==='deepseek_harness') {
      if (r.type!=='assistant/message' || !r.data?.usage) return
      const u=r.data.usage
      event={session,time:r.time,key:session+':'+(r.seq ?? seq),model:r.data.model??r.data.agentModel??r.data.message?.source?.model,
        fields:usage(u.inputTokens,u.outputTokens,u.cacheReadTokens,u.cacheWriteTokens)}
    } else if (id==='musecode') {
      if (r.type!=='model_completed' || !r.usage) return
      const u=r.usage
      event={session,time:r.timestamp ?? r.time,key:r.source_run_record_id ?? r.id,model:r.model,
        fields:usage(u.input_tokens,u.output_tokens,u.cached_tokens ?? u.cache_read_tokens,u.cache_write_tokens,true)}
    } else if (id==='kimicode') event=kimiEvent(r,session,seq)
    else if (id==='copilot_cli') event=copilotEvent(r,session)
    else {
      event=chatUsage(id,r,session)
      if(event&&(id==='claude'||id.startsWith('qoder')||id==='qwenwork')){
        if(r.agentId||r.isSidechain===true)event.agent={role:roleFor(metaType||r.agentType||r.attributionAgent),child:r.agentId}
        else if(r.isSidechain===false)event.agent={role:'main'}
        event.skill=r.attributionSkill
      }
    }
    if (event) {
      sink.put(event)
      // Old QwenWork logs may expose both IDs. The new database sometimes has
      // just the message ID. Never alias one message to two different requests.
      if (id==='qwenwork' && r.message?.id && r.message.usage?.request_id && sink.seen.has(event.key)) {
        const keys=sink.qwenworkMessages??=new Map()
        const name='m:'+r.message.id
        keys.set(name,keys.has(name) && keys.get(name)!==event.key ? null : event.key)
      }
    }
  },sink.stats)
}
