import path from 'node:path'
import os from 'node:os'
import { VERSION, validDate } from '../shared/catalog.mjs'
import { readReport, validateYear } from '../shared/report.mjs'
import { clock, Collector } from './collect.mjs'
import { filesUnder, isFile } from './io.mjs'
import { readLog } from './logs.mjs'
import { codexHomes } from './codex-roots.mjs'
import { readCodex, finishCodex } from './codex.mjs'
import { readDatabase } from './databases.mjs'
import { readQwen, readGrok, finishGroups } from './reconcile.mjs'

export function discover(options) {
  const home=options.home
  const env=options.env
  const appdata=env.APPDATA || path.join(home,process.platform==='win32'?'AppData/Roaming':'Library/Application Support')
  const xdg=env.XDG_DATA_HOME || path.join(home,'.local','share')
  const root=(key,folder)=>env[key] || path.join(home,folder)
  const result=new Map()
  const entry=id=>{
    if (!result.has(id)) result.set(id,{files:new Set(),errors:0})
    return result.get(id)
  }
  function many(id,base,pattern,depth=6) {
    if (options.include && !options.include.has(id)) return
    const e=entry(id)
    for (const file of filesUnder(path.resolve(home,base),(p)=>pattern.test(p.replaceAll('\\','/')),depth,()=>e.errors++)) e.files.add(file)
  }
  function one(id,base) {
    if (options.include && !options.include.has(id)) return
    const file=path.resolve(home,base)
    try { if (isFile(file)) entry(id).files.add(file) } catch { entry(id).errors++ }
  }
  if (!options.include || options.include.has('codex')) {
    for (const location of codexHomes(home,env)) for (const sub of ['sessions','archived_sessions']) {
      many('codex',path.join(location,sub),/\/[^/]*\.jsonl(?:\.(?:zstd?|gz))?$/)
    }
  }
  for (const [id,dir] of Object.entries({
    claude:root('CLAUDE_CONFIG_DIR','.claude'),qodercli:'.qoder',qodercli_cn:'.qoder-cn',qwenwork:'.qwenworkcn',
    workbuddy:'.workbuddy',workbuddy_ai:'.workbuddy-ai',codebuddy:'.codebuddy',cmdcode:'.commandcode'
  })) many(id,path.join(dir,'projects'),/\.jsonl$/,5)
  for(const [id,dir] of [['qodercli','.qoder'],['qodercli_cn','.qoder-cn']])
    many(id,path.join(dir,'logs'),/\.jsonl$/,6)
  many('qwenwork','.qwenworkcn/.harness',/\/qwenwork\/qwenwork\.db$/,2)
  one('qoder',path.join(appdata,'Qoder/SharedClientCache/cache/db/local.db'))
  one('qoderwork',path.join(appdata,'QoderWork/data/agents.db'))
  many('gemini','.gemini/tmp',/\/chats\/session-[^/]*\.json$/,4)
  for (const base of ['.gemini/antigravity','.gemini/antigravity-cli']) {
    many('antigravity',base,/\/conversations\/[^/]*\.db$/,4)
  }
  many('antigravity',path.join(root('T3CODE_HOME','.t3'),'userdata/providers/antigravity'),/\/antigravity-acp\/conversations\/[^/]*\.db$/,4)
  one('minimax','.minimax/v2/sqlite/runtime-state.sqlite')
  const grok=root('GROK_HOME','.grok')
  one('grok',path.join(grok,'logs/unified.jsonl'))
  many('grok',grok,/\/(?:agent-host[^/]*\/sessions\/[^/]+|sessions\/[^/]+\/[^/]+)\/usage\.json$/,3)
  const hermes=root('HERMES_HOME','.hermes')
  one('hermes',path.join(hermes,'state.db'))
  many('hermes',path.join(hermes,'profiles'),/\/state\.db$/,1)
  many('deepseek_harness','.dsh/sessions',/\/session(?:\.v\d+)?\.jsonl(?:\.zstd?)?$/)
  many('openharness','.openharness/data/sessions',/\.json$/,3)
  many('pi',path.join(root('PI_CODING_AGENT_DIR','.pi/agent'),'sessions'),/\.jsonl$/)
  many('prime_agent','.prime/agent/sessions',/\.jsonl$/)
  many('prime_agent','.prime/agent/session-artifacts',/\.jsonl$/)
  many('musecode',path.join(xdg,'muse/sessions'),/\/session\.jsonl$/)
  many('qwencode',path.join(root('QWEN_RUNTIME_DIR','.qwen'),'usage'),/\/token-usage-[^/]*\.jsonl$/,1)
  one('qwencode',path.join(root('QWEN_RUNTIME_DIR','.qwen'),'usage_record.jsonl'))
  for (const dir of [root('KIMI_CODE_HOME','.kimi-code'),root('KIMI_SHARE_DIR','.kimi')])
    many('kimicode',path.join(dir,'sessions'),/\/wire\.jsonl$/)
  many('copilot_cli',path.join(root('COPILOT_HOME','.copilot'),'session-state'),/\/events\.jsonl$/,2)
  one('zcode','.zcode/cli/db/db.sqlite')
  for (const id of ['opencode','mimocode']) {
    for (const base of [path.join(xdg,id),path.join(appdata,id)]) {
      many(id,base,new RegExp('/'+id+'[^/]*\\.db$'),0)
      many(id,path.join(base,'storage/message'),/\/msg_[^/]*\.json$/,2)
    }
  }
  const claw=path.join(root('OPENCLAW_STATE_DIR','.openclaw'),'agents')
  many('openclaw',claw,/\/agent\/openclaw-agent\.sqlite$/,3)
  many('openclaw',claw,/\/sessions\/[^/]+\.jsonl$/,3)
  return result
}

export async function scan({home=os.homedir(), env=home===os.homedir()?process.env:{},
  year,zone=Intl.DateTimeFormat().resolvedOptions().timeZone,now=new Date(),include,through,
  progress=()=>{}}={}) {
  const toLocal=clock(zone)
  const today=toLocal(now)[0]
  year=validateYear(year ?? Number((through??today).slice(0,4)))
  if (year>Number(today.slice(0,4))) throw new Error('请选择今年或更早的年份。')
  through??=year===Number(today.slice(0,4))?today:year+'-12-31'
  if(!validDate(through,year)||through>today)throw new Error('截止日需要是所选年份内不晚于今天的日期，例如 2026-12-19。')
  const options={home,env,year,zone,through,toLocal,include,until:+now}
  const sources=new Map()
  const found=discover(options)
  const total=[...found.values()].reduce((s,x)=>s+x.files.size,0)
  let scanned=0
  // Read the live SQLite sessions before large archive streams. Keep the
  // catalog order in the report and defer a fresh pass until other tools finish.
  const order=[...found.keys()].sort((a,b)=>Number(b==='antigravity')-Number(a==='antigravity'))
  for (const id of order) {
    const group=found.get(id)
    if (!group.files.size && !group.errors) continue
    const sink=new Collector(id,options)
    sink.stats.unreadable=group.errors
    for (const file of group.files) {
      if (scanned%40===0 || !sink.stats.files) progress({id,scanned,total})
      try {
        if (id==='codex') await readCodex(file,sink)
        else if (id==='grok') await readGrok(file,sink)
        else if (id==='qwencode') await readQwen(file,sink)
        else if (/\.(?:db|sqlite)$/.test(file)) await readDatabase(file,sink)
        else await readLog(file,sink)
      } catch { sink.stats.unreadable++ }
      sink.stats.files++
      scanned++
    }
    if (id==='codex') finishCodex(sink)
    if (id==='grok'||id==='qwencode') finishGroups(sink)
    sources.set(id,sink.finish())
  }
  const id='antigravity',group=found.get(id),first=sources.get(id)
  if(first && first.unreadable>group.errors){
    // Do not append a partially read file twice or mix request sets.
    progress({id,scanned,total,retry:true})
    await new Promise(done=>setTimeout(done,600))
    const retry=new Collector(id,options)
    retry.stats.unreadable=group.errors
    for(const file of group.files){
      try{await readDatabase(file,retry)}
      catch{retry.stats.unreadable++}
      retry.stats.files++
    }
    if(retry.stats.unreadable<first.unreadable)sources.set(id,retry.finish())
  }
  progress({scanned,total,done:true})
  const ordered=[...found.keys()].filter(k=>sources.has(k)).map(k=>sources.get(k))
  return readReport({version:VERSION,kind:'local',year,zone,through,sources:ordered})
}
