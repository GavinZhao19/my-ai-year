import {roleFor} from '../shared/roles.mjs'
import path from 'node:path'
import { num, usage, weight } from './collect.mjs'
import { readRecords } from './io.mjs'

function tokens(u) {
  if (!u) return null
  if (!u.input_tokens && !u.output_tokens && u.total_tokens) return {...usage(0,0),other:num(u.total_tokens)}
  return usage(u.input_tokens, u.output_tokens, u.cached_input_tokens, u.cache_write_input_tokens,true)
}
function signature(f) { return [f.input,f.output,f.read,f.write,f.other].join('/') }
const filter = line => {
  const head=line.subarray(0,640)
  return head.includes('"token_usage_record"') || head.includes('"token_count"') || head.includes('"session_meta"') || head.includes('"turn_context"') ||
    (head.includes('"event_msg"') && line.includes('"token_count"'))
}

export async function readCodex(file, sink) {
  const fallback=path.basename(file).replace(/\.jsonl(?:\.(?:zstd?|gz))?$/,'')
  let session=fallback, parent='', prev=null,contextModel
  const modern=[], legacy=[],byTurn=new Map()
  await readRecords(file,filter,r=>{
    const p=r?.payload
    if (!p) return
    if (r.type==='session_meta') {
      session=p.id || p.session_id || session
      parent=p.forked_from_id || p.source?.subagent?.thread_spawn?.parent_thread_id || ''
      const spawn=p.source?.subagent?.thread_spawn
      sink.threads??=new Map()
      if(spawn) sink.threads.set(session,{role:roleFor(spawn.agent_role||p.agent_role),child:session})
      else if(['cli','exec','vscode'].includes(p.source)) sink.threads.set(session,{role:'main'})
      contextModel=undefined
      return
    }
    if (r.type==='turn_context') {
      contextModel=p.model??p.model_slug
      if (p.turn_id && contextModel) byTurn.set(p.turn_id,contextModel)
      return
    }
    if (r.type==='token_usage_record') {
      const f=tokens(p.usage)
      if (!f || !weight(f)) return
      const owner=p.thread_id || p.session_id || session
      const end=num(p.thread_token_usage?.total_tokens)
      const key=p.response_id ? 'reply:'+p.response_id : [owner,r.timestamp,end,signature(f)].join(':')
      const model=p.model??p.model_slug??p.usage?.model??r.model??byTurn.get(p.turn_id)
      modern.push({time:r.timestamp, session:owner, key, fields:f, end,model,turn:p.turn_id,
        fallbackModel:owner===session?contextModel:undefined})
      return
    }
    if (r.type!=='event_msg' || p.type!=='token_count' || !p.info) return
    const total=tokens(p.info.total_token_usage)
    const f=tokens(p.info.last_token_usage)
    const end=total?weight(total):0
    if (total && prev && end===weight(prev) && signature(total)===signature(prev)) {
      sink.stats.removed++
      return
    }
    let fields=f && weight(f) ? f : null
    if (!fields && total) {
      if (!prev || end<weight(prev)) fields=total
      else {
        const delta=Object.fromEntries(Object.entries(total).map(([k,v])=>[k,v-prev[k]]))
        if (Object.values(delta).every(i=>i>=0)) fields=delta
        else fields={...usage(0,0),other:end-weight(prev)}
      }
    }
    if (total) prev=total
    if (!fields || !weight(fields)) return
    legacy.push({time:r.timestamp,session,fields,end,parent,model:p.info.model??p.model??byTurn.get(p.turn_id)??contextModel})
  },sink.stats)
  // Pair once, per log. Exact cumulative match also covers records emitted seconds apart.
  const byEnd=new Map(), byUsage=new Map()
  sink.mirrors ??= new Set()
  for (const item of modern) {
    // A log can contain another thread's requests. Join on turn ID before using a
    // same-thread context. Explicit per-request model labels take priority.
    item.model??=byTurn.get(item.turn)??item.fallbackModel
    if (item.end) byEnd.set(item.end,item)
    const sig=signature(item.fields)
    if (!byUsage.has(sig)) byUsage.set(sig,[])
    byUsage.get(sig).push(item)
    sink.put(item)
  }
  for (const item of legacy) {
    const sig=signature(item.fields)
    // Replayed parent prefixes can have a new timestamp but the same counters.
    const snap=[item.end,sig].join(':')
    const owner=item.session
    const key=owner+':'+snap+(item.end?'':':'+item.time)
    // A compaction can change the baseline of one counter but not the other.
    // Consume each matching request at most once, using this log's exact usage tuple.
    let match=item.end && byEnd.get(item.end)
    if (!match || match.used || weight(match.fields)!==weight(item.fields)) {
      match=byUsage.get(sig)?.find(x=>!x.used)
    }
    if (match) {
      match.used=true
      sink.mirrors.add(key)
      sink.stats.removed++
      continue
    }
    if (item.parent && item.end) {
      sink.copied ??= []
      sink.copied.push({...item,key,original:item.parent+':'+snap})
    } else sink.put({...item,key})
  }
}

export function finishCodex(sink) {
  for (const key of sink.mirrors || []) {
    if (sink.seen.delete(key)) sink.stats.removed++
  }
  if (!sink.copied) return
  const keys=new Set(sink.copied.map(x=>x.key))
  for (const item of sink.copied) {
    if (sink.seen.has(item.original) || keys.has(item.original) || sink.mirrors?.has(item.original) || sink.mirrors?.has(item.key)) sink.stats.removed++
    else sink.put(item)
  }
  delete sink.copied
}
