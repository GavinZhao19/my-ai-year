import {build} from 'esbuild'
import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import {marker} from '../lib/template.mjs'
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const read=p=>fs.readFileSync(p,'utf8')
const common={bundle:true,loader:{'.webp':'dataurl','.woff2':'dataurl','.html':'text','.txt':'text'},legalComments:'inline'}
const web=async entry=>(await build({...common,entryPoints:[entry],write:false,minify:true,target:['es2022','safari16.4']})).outputFiles[0].text
const embed=s=>s.replace(/<\/script/gi,'<\\/script')
const css=await web('web/style.css')
const js=await web('web/app.mjs')
const html=read('web/index.html').replace('/*CSS*/',()=>css).replace('/*JS*/',()=>embed(js)).replace('/*NOTICES*/',()=>embed(read('THIRD_PARTY.md')+'\n'+read('LICENSE')))
if(html.split(marker).length!==2)throw Error('Unexpected private template')
fs.mkdirSync('dist',{recursive:true})
fs.writeFileSync('dist/index.html',html)
await build({...common,entryPoints:['bin/year.mjs'],outfile:'dist/year.mjs',format:'esm',platform:'node',target:'node22',external:['@napi-rs/canvas']})
console.log('已构建本地扫描器和离线年报。')
fs.mkdirSync('skills/my-ai-year/scripts',{recursive:true})
fs.copyFileSync('dist/year.mjs','skills/my-ai-year/scripts/year.mjs')
for (const name of ['LICENSE','THIRD_PARTY.md']) fs.copyFileSync(name,'skills/my-ai-year/references/'+name)
await import('./copy-page.mjs')
