import {zipSync} from 'fflate'
import {TOOLS,formatInt,pad} from '../shared/catalog.mjs'
import {normalize,nice,label,peaks,formatNote,known,dayScope} from '../shared/data.mjs'
import {painted} from '../shared/ensemble.mjs'
import {sheets} from './ensemble.mjs'

const $=id=>document.getElementById(id)
const all=sel=>Array.from(document.querySelectorAll(sel))
const node=(tag,txt,cn='')=>{const el=document.createElement(tag);el.className=cn;if(txt!=null)el.textContent=txt;return el}
const payload=JSON.parse($('report-data').textContent)
const share=payload?.audit?.share
$('withQr').hidden=!share
$('qr').checked=!!share
let state,selection=[],active=0,urls=[],timer,version=0
function toast(s){
 clearTimeout(timer);$('toast').textContent=s;$('toast').hidden=false
 timer=setTimeout(()=>$('toast').hidden=true,3200)
}
function download(blob,name){
 const a=node('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove()
 setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
for(const b of all('[data-close]'))b.onclick=()=>b.closest('dialog').close()
for(const d of all('dialog'))d.addEventListener('click',e=>{if(e.target===d&&e.clientX>0){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()}})
const asBytes=blob=>blob.arrayBuffer().then(b=>new Uint8Array(b))
function capture(p,s,hide,qr){
 const b64=payload.images[(qr?'分享版/':'')+(hide?'隐藏型号/':'')+p.name]
 if(!b64)throw Error('缺少内嵌原图')
 const data=Uint8Array.from(atob(b64),c=>c.charCodeAt(0))
 return new Blob([data],{type:'image/png'})
}
function details(s){
 const area=$('ranks');area.replaceChildren()
 for(const [name,rows] of [['Harness',s.ranks],['Agent 角色',s.agents],['模型',s.models]]){
  const block=node('section');block.append(node('h3',name+'   /   '+(rows.length||'未识别')))
  rows.forEach((r,i)=>{
   const line=node('div',null,'row')
   line.append(node('span',pad(i+1)+'　'+r.name),node('b',r.total==null?'—':formatInt(r.total)))
   block.append(line)
  })
  area.append(block)
 }
 $('exact').textContent=['累计 '+formatInt(s.total)+' Token',s.peakValue&&'最高日 '+formatInt(s.peakValue),s.monthHigh&&'最高月 '+formatInt(s.monthHigh),s.children!=null&&'子 Agent 实例 '+formatInt(s.children)].filter(Boolean).join('   /   ')
 const audit=payload.audit
 const grid=$('sources')
 grid.replaceChildren()
 if(audit){
  const note=node('p','统计上限 '+new Intl.DateTimeFormat('zh-CN',{timeZone:audit.zone,dateStyle:'medium',timeStyle:'medium',hour12:false}).format(new Date(audit.asOf))+' · '+audit.zone+'  /  '+formatInt(audit.counted)+' 条计量记录')
  grid.append(note)
  const table=node('table')
  const row=(tags,fields)=>{const tr=node('tr');for(const field of fields)tr.append(node(tags,field));table.append(tr)}
  row('th',['来源','记录数','其中缓存','总量'])
  for(const r of audit.sources.filter(r=>r.total>0).sort((a,b)=>b.total-a.total)){
   row('td',[TOOLS[r.id],formatInt(r.events),formatInt(r.cached),formatInt(r.total)])
  }
  grid.append(table)
 }
 const scope=$('scope')
 scope.replaceChildren()
 const note=t=>scope.append(node('p',t))
 for(const x of s.data.sources||[]){
   const h=TOOLS[x.id]
   if(x.replayCount||x.stepOnlyCount){
     const n=s.ranks.find(r=>r.name===h)?.total
     if(n!=null){
       const raw=n+x.replayTokens-x.stepOnlyTokens
       const change=(x.replayTokens?' − '+formatInt(x.replayTokens):'')+(x.stepOnlyTokens?' + '+formatInt(x.stepOnlyTokens):'')
       note(h+' 的生成记录合计 '+formatInt(raw)+' Token。'+(x.replayCount?'排除 '+formatInt(x.replayCount)+' 条重复记录。':'')+(x.stepOnlyCount?'补入 '+formatInt(x.stepOnlyCount)+' 个仅见于步骤明细的请求。':''))
       note(formatInt(raw)+change+' = '+formatInt(n)+' Token')
     }
   }
   if(!x.events&&!(x.unreadable||x.invalid))note(h+' 检出本地文件，本期没有可核实的计量记录，未列入榜单。')
   if(x.unreadable||x.invalid)note(h+' 有 '+x.unreadable+' 个文件无法读取，'+x.invalid+' 条记录解析失败。')
   if(x.id==='openharness'&&x.events)note('OpenHarness 按会话累计去重，归入会话创建日。跨日会话没有逐调用时间。')
   if(x.id==='qwenwork'&&x.events)note('千问办公只计有用量信息的助手回复。没有用量的任务无法补全。')
   if(x.id==='copilot_cli'&&x.events)note('Copilot CLI 仅计会话结束时可见的输出。')
 }
 if(dayScope(s))note(dayScope(s)+'。只含年合计的用量没有分摊到具体日期。')
 const missing=[]
 if(s.knownModels<s.total)missing.push('未归到具体模型 '+formatInt(s.total-s.knownModels))
 if(s.knownAgents<s.total)missing.push('未归到具体角色 '+formatInt(s.total-s.knownAgents))
 if(missing.length)note(missing.join(' Token　·　')+' Token。缺失可能重叠。')
 scope.hidden=!scope.childElementCount
 $('saveData').hidden=!!s.masked
}
function showLarge(n){
 active=(n+selection.length)%selection.length
 const p=selection[active]
 if(!p.blob)return
 $('preview').src=p.url
 $('largeTitle').textContent=p.title+(p.pageTotal>1?' · '+(p.page+1)+'/'+p.pageTotal:'')
 if(!$('lightbox').open)$('lightbox').showModal()
}
$('prev').onclick=()=>showLarge(active-1)
$('next').onclick=()=>showLarge(active+1)
$('lightbox').onkeydown=e=>{if(e.key==='ArrowRight')showLarge(active+1);if(e.key==='ArrowLeft')showLarge(active-1)}
$('saveOne').onclick=()=>{const p=selection[active];download(p.blob,p.name)}
function stylePanel(s){
 $('date').textContent=label(s)
 $('total').replaceChildren(document.createTextNode(nice(s.total)+' '),node('span','Token'))
 $('counts').textContent=known(s.ranks.length)+' 款 Harness　/　'+known(s.agents.length)+' 种 Agent 角色　/　'+known(s.models.length)+' 款模型'
 $('peaks').replaceChildren(...peaks(s).map(p=>{const b=node('section');b.append(node('p',p.label+'　'+p.name),node('strong',p.amount));return b}))
}
async function refresh(s){
 if(!s){$('empty').hidden=false;$('work').hidden=true;return}
 state=s
 const round=++version, hide=$('mask').checked, qr=!!share&&$('qr').checked
 const gaps=(s.data.sources||[]).filter(r=>r.unreadable||r.invalid)
 $('gaps').hidden=!gaps.length
 $('gaps').textContent=gaps.map(r=>TOOLS[r.id]+' 有 '+r.unreadable+' 个文件未读取，'+r.invalid+' 条记录未解析').join('。')+'。仅统计已读记录，请核对后再分享。'
 $('qrHint').hidden=!qr
 $('qrHint').className=share?.preview?'previewHint':''
 $('qrHint').textContent=qr?(share.preview?'预览码的安装页尚未上线。现在发图请关闭「带二维码」。':'扫码打开 Skill 安装页，二维码不含你的用量。'):''
 $('empty').hidden=true
 $('numbers').hidden=false
 $('work').hidden=false
 $('saveAll').disabled=true
 $('saveAll').textContent='正在制图…'
 $('gallery').replaceChildren()
 for(const u of urls)URL.revokeObjectURL(u)
 urls=[]
 selection=sheets(s)
 const total=selection.length
 $('collection').textContent=total===3?'三张年报':total+' 张年报'
 $('kind').textContent=(s.kind==='demo'?'虚构示例':!s.data.sources?'导入汇总':'本机可核实用量')+(hide?' · 型号已隐藏':'')
 $('measure').textContent=formatNote(painted(s,hide))
 stylePanel(s);details(painted(s,hide))
 if(round!==version)return
 for(const [i,p] of selection.entries()){
  const b=await capture(p,s,hide,qr)
  if(qr||hide)p.name=p.name.replace(/\.png$/,(hide?'-隐藏型号':'')+(qr?(share.preview?'-预览码':'-分享版'):'')+'.png')
  if(round!==version)return
  p.blob=b;p.url=URL.createObjectURL(b);urls.push(p.url)
  const box=node('article'),button=node('button',null,'poster'),img=node('img')
  img.alt='放大'+p.title+(p.pageTotal>1?' 第 '+(p.page+1)+' 页':'');img.src=p.url;button.setAttribute('aria-label',img.alt)
  button.onclick=()=>showLarge(i);button.append(img)
  const row=node('div',null,'row caption'),name=node('b'),save=node('button','保存 PNG ↓')
  name.append(node('em',pad(p.index+1)),document.createTextNode(p.title+(p.pageTotal>1?' · '+(p.page+1)+'/'+p.pageTotal:'')))
  save.onclick=()=>download(b,p.name);save.title='保存 '+p.title
  row.append(name,save);box.append(button,row);$('gallery').append(box)
 }
 $('saveAll').disabled=false;$('saveAll').textContent='打包下载 '+total+' 张 ↓'
}
const fail=e=>{toast(e.message);$('saveAll').textContent='制图失败';console.error(e)}
$('qr').onchange=$('mask').onchange=()=>refresh(state).catch(fail)
$('saveData').onclick=()=>download(new Blob([JSON.stringify(state.data,null,2)],{type:'application/json'}),'AI用量-'+state.through+'.json')
$('saveAll').onclick=async()=>{
 const files={},v=version
 for(const p of selection)files[p.name]=await asBytes(p.blob)
 if(v!==version){toast('数据已改变，请重新下载。');return}
 download(new Blob([zipSync(files,{level:0})],{type:'application/zip'}),'AI年报-'+state.through+($('mask').checked?'-隐藏型号':'')+($('qr').checked?(share?.preview?'-预览码':'-分享版'):'')+'.zip')
}
refresh(payload?.data?normalize(payload.data):null).catch(fail)
