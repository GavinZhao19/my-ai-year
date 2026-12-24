import fs from 'node:fs'
import path from 'node:path'

// Inspect directory names only. Never search arbitrary files for credentials,
// project text or templates. The scanner still reads only session logs.
const projectBases=['Desktop','Documents','Downloads','Developer','Projects','workspace','Work','Code','src','dev']
const skip=/^(?:node_modules|__pycache__|venv|vendor|dist|target|build|backups?|archives?|trash|备份|归档|fixtures?|testdata|coverage|out|Pods|Library|DerivedData|\.git)$|\.(?:app|bundle|photoslibrary|framework)$/i
const directory=p=>{
 try{return fs.lstatSync(p,{throwIfNoEntry:false})?.isDirectory()===true}
 catch{return false}
}
export function codexHomes(home,env){
 const standard=path.join(home,'.codex')
 // A caller that explicitly limited CODEX_HOME to an alternate directory
 // must not also have the user's default history added to that scope.
 if(env.CODEX_HOME&&path.resolve(home,env.CODEX_HOME)!==standard)return [path.resolve(home,env.CODEX_HOME)]
 const found=new Set([standard])
 const add=p=>{if(directory(p)&&(directory(path.join(p,'sessions'))||directory(path.join(p,'archived_sessions'))))found.add(p)}
 const local=path.join(home,'.local')
 if(directory(local))add(path.join(local,'codex-home'))
 add(path.join(home,'codex-home'))
 const queue=projectBases.map(n=>[path.join(home,n),0])
 const budget=12000
 for(let i=0;i<queue.length&&i<budget;i++){
  const [base,depth]=queue[i]
  if(!directory(base))continue
  let children
  try{children=fs.readdirSync(base,{withFileTypes:true})}catch{continue}
  for(const item of children){
   if(!item.isDirectory()||item.isSymbolicLink())continue
   const next=path.join(base,item.name)
   if(item.name==='.local'){add(path.join(next,'codex-home'));continue}
   if(item.name==='.codex'||item.name==='codex-home'){add(next);continue}
   if(depth<4&&queue.length<budget&&!item.name.startsWith('.')&&!skip.test(item.name))queue.push([next,depth+1])
  }
 }
 return [...found]
}
