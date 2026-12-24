#!/usr/bin/env node
import {writeFileSync,mkdirSync,mkdtempSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {homedir} from 'node:os'
import {parseArgs} from 'node:util'
import {scan} from '../lib/scan.mjs'
import {normalize,fromScan,compactText} from '../shared/data.mjs'
import {page} from '../lib/template.mjs'
import {period,audit,digest} from '../lib/snapshot.mjs'
import {sheets} from '../web/ensemble.mjs'
import {posters} from '../scripts/paint.mjs'
import {TOOLS} from '../shared/catalog.mjs'
import {shareLink} from '../shared/share-link.mjs'
import template from '../dist/index.html'

async function main(){
 if(process.platform!=='win32')process.umask(0o077)
 const options={out:{type:'string'},year:{type:'string'},through:{type:'string'},'as-of':{type:'string'}}
 const {values:a}=parseArgs({options})
 const span=period(a)
 // Verify the renderer before spending time reading logs. Never serve a demo or stale file.
 let lib
 try{lib=(await import('@napi-rs/canvas')).default}
 catch{throw Error('找不到当前系统的制图模块。请使用适合本机的完整压缩包。')}
 let last=0
 console.log('只读扫描本机 '+span.year+' 年用量，截止 '+span.now.toISOString()+'。')
 const report=await scan({...span,progress:({total,scanned,done,retry})=>{
   if(retry){console.log('部分 Antigravity 数据库未读到，正在重新核对该来源。');return}
   if(!done&&total&&Date.now()-last>15000){last=Date.now();console.log('已检查 '+scanned+' / '+total+' 个文件')}
 }})
 const raw=fromScan(report)
 if(!raw)throw Error('未找到可计量的本机记录。请检查本机文件权限、用户目录和年份。没有生成年报。')
 const s=normalize(raw),check=audit(s,report,span.now)
 const images=new Map(),assets={}
 await posters(s,lib,(name,b)=>{
   if(!Buffer.isBuffer(b)||!b.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))||b.readUInt32BE(16)!==1080||b.readUInt32BE(20)!==1440)
     throw Error('生成的图片尺寸或编码异常。')
   images.set(name,b)
   assets[name]=b.toString('base64')
 },true)
 const names=sheets(s).map(p=>p.name)
 if(names.length<3||!names.every(k=>['','隐藏型号/','分享版/','分享版/隐藏型号/'].every(prefix=>images.has(prefix+k))))throw Error('年报页面不完整。')
 check.png=Object.fromEntries(names.map(k=>[k,digest(images.get(k))]))
 check.share={...shareLink,png:Object.fromEntries(names.map(k=>[k,digest(images.get('分享版/'+k))]))}
 // A second run can encounter files created after the cutoff. Preserve scan
 // diagnostics separately so the same counted data renders identical pages.
 const visible={...check,sources:check.sources.map(({files,skipped,...item})=>item)}
 const contents=page(template,s,{audit:visible,images:assets})
 const dest=resolve(a.out||join(homedir(),'My AI Year'))
 mkdirSync(dest,{recursive:true,mode:0o700})
 const dir=mkdtempSync(join(dest,s.through+'-'))
 const put=(name,body)=>writeFileSync(join(dir,name),body,{flag:'wx',mode:0o600})
 mkdirSync(join(dir,'分享版'),{mode:0o700})
 for(const name of names){
   put(name,images.get(name))
   put(join('分享版',name),images.get('分享版/'+name))
 }
 put('用量汇总.json',JSON.stringify(s.data,null,2)+'\n')
 put('核对记录.json',JSON.stringify(check,null,2)+'\n')
 put('我的AI年报.html',contents)
 console.log(compactText(s))
 console.log('按日历、月份和工具复核一致，共 '+s.total+' Token，生成 '+names.length+' 张原图。')
 console.log('另存 '+names.length+' 张带码年报到「分享版」。'+(shareLink.preview?'预览码入口尚未上线，请先分享无二维码原图。':'扫码打开 Skill 安装页。'))
 for(const x of s.data.sources||[])if(x.unreadable||x.invalid)
   console.warn((TOOLS[x.id]||'来源')+' 有 '+x.unreadable+' 个文件无法读取，'+x.invalid+' 条记录无法解析。合计限于已读记录，分享前请核对。')
 if(s.partial)console.log('仅统计可核实的记录。缺口、重复项及各来源可在离线网页展开查看。')
 console.log(join(dir,'我的AI年报.html'))
}
main().catch(e=>{console.error(e.message);process.exitCode=1})
