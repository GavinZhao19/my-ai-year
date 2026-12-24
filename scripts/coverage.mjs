import {readFileSync as read} from 'node:fs'
import assert from 'node:assert/strict'
import {TOOLS} from '../shared/catalog.mjs'

export function coverage(p){
 const names=p.split('\n').filter(s=>s.startsWith('• ')).flatMap(s=>s.slice(2).replace(/。$/,'').split('、'))
 const key=name=>name.replace(/（.*$/,'').replace(/^GitHub Copilot CLI$/,'Copilot CLI')
 const lookup=new Map(names.map(v=>[key(v),v]))
 assert.equal(lookup.size,names.length,'Prompt 有重复线索')
 const rows=read('skills/my-ai-year/references/MEASUREMENT.md','utf8').split('\n').filter(line=>line.startsWith('| ')&&line.includes(' · `'))
 const keys=rows.map(r=>r.split('`')[1])
 const all=Object.keys(TOOLS).filter(k=>!['other','cursor','gemini_group'].includes(k))
 assert.deepEqual([...keys].sort(),all.sort(),'请同步来源说明和解析器')
 const scan=read('lib/scan.mjs','utf8'),db=read('lib/databases.mjs','utf8')
 const supported=keys.map((k,i)=>{
   const label=TOOLS[k]
   assert.ok(rows[i].startsWith('| '+label+' · '),'来源名称与代码不一致 '+k)
   assert.ok(new RegExp('\\b'+k+'\\b').test(scan),'缺发现规则 '+k)
   assert.ok(lookup.has(label),'Prompt 漏写 '+label)
   return lookup.get(label)
 })
 assert.match(scan,/one\('zcode','\.zcode\/cli\/db\/db\.sqlite'\)/)
 assert.match(db,/FROM model_usage\b/)
 assert.ok(names.length>=68)
 for (const v of ['Cursor','ZCode','OpenClaw','OpenCode','千问办公','豆包工作','Devin','Qoder IDE','Qoder Desktop','GitHub Copilot CLI','Claude','Gemini','Kimi','DeepSeek','CodeBuddy Code','AGY'])assert.ok(names.some(n=>n===v||n.startsWith(v+'／')||n.startsWith(v+'（')||n.endsWith('（'+v+'）')),v)
 assert.match(p,/清单外/)
 const more=names.filter(name=>!supported.includes(name))
 const md=['# AI 应用排查清单','','## Skill 自动查找的 '+supported.length+' 个来源','',supported.join('、')+'。','','逐项查阅[路径、字段和已知限制](skills/my-ai-year/references/MEASUREMENT.md)。Copilot CLI 仅计可见输出，千问办公为实验支持。','','## 纯 Prompt 另外提示检查的 '+more.length+' 个来源','',more.join('、')+'。','','共 '+names.length+' 项线索。可能包含同一个产品的不同入口和版本。还应主动查找清单外的工具、插件、自定义目录和历史归档。','','## 什么会算进去','','只有能归属到当年、可核验且去重后大于零的 Token 才能进榜。安装过、出现过目录或仅有额度、积分、调用次数，都无法据此推算用量。客户端没有权限时，可提供脱敏的计量导出。工具、模型和角色分别排行，不能相加。',''].join('\n')
 return {names,more,supported,md}
}
