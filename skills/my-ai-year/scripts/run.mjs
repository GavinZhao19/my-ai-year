#!/usr/bin/env node
import {copyFileSync,mkdtempSync,rmSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {spawnSync} from 'node:child_process'
import {parseArgs} from 'node:util'

const skill=fileURLToPath(new URL('.',import.meta.url))
const win=process.platform==='win32'
if(!win)process.umask(0o077)
function launch(command,args,cwd,stage){
 const r=spawnSync(command,args,{cwd,stdio:'inherit',windowsHide:true,env:{...process.env,npm_config_update_notifier:'false'}})
 if(r.error?.code==='ENOENT')throw Error('未找到 '+command+'。请确认 Node.js 24 和 npm 可运行。')
 if(r.error)throw r.error
 if(r.status!==0)throw Error(stage+'失败，请检查上面的提示。')
}
function main(){
 const argv=process.argv.slice(2)
 if(argv.includes('--help')){
  console.log('node scripts/run.mjs [--out PATH] [--as-of ISO_TIME | --through YYYY-MM-DD | --year YYYY]')
  return
 }
 const [major,minor]=process.versions.node.split('.').map(Number)
 if(major<22||major===22&&minor<15||major===23&&minor<8)throw Error('请安装 Node.js 24，当前版本不支持所需的压缩归档和 SQLite。')
 const {values}=parseArgs({args:argv,options:Object.fromEntries(['out','year','as-of','through'].map(name=>[name,{type:'string'}]))})
 if(values.out!==undefined)values.out=resolve(values.out)
 const opts=Object.entries(values).flatMap(([key,val])=>['--'+key,val])
 const files=['package.json','package-lock.json','year.mjs']
 for(const name of files)if(!existsSync(join(skill,name)))throw Error('安装不完整，缺少 scripts/'+name+'。请安装完整的 my-ai-year 目录。')
 const tmp=mkdtempSync(join(tmpdir(),'my-ai-year-'))
 try{
  for(const name of files)copyFileSync(join(skill,name),join(tmp,name))
  const flags=['ci','--prefer-offline','--no-audit','--no-fund','--ignore-scripts','--include=optional','--loglevel=error']
  if(win)launch('cmd.exe',['/d','/c','npm',...flags],tmp,'准备绘图依赖')
  else launch('npm',flags,tmp,'准备绘图依赖')
  launch(process.execPath,[join(tmp,'year.mjs'),...opts],process.cwd(),'生成本机年报')
 }finally{
  rmSync(tmp,{force:true,recursive:true,maxRetries:4,retryDelay:180})
 }
}
try{main()}catch(e){console.error(e.message);process.exitCode=1}
