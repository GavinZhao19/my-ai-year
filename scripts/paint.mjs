import {skillPoster} from './skill-qr.mjs'
import {art,bands} from '../web/draw.mjs'
import {paint,sheets} from '../web/ensemble.mjs'
import sans from '@fontsource-variable/archivo/files/archivo-latin-wght-normal.woff2'
import mono from '@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2'

const decode=url=>Buffer.from(url.slice(url.indexOf(',')+1),'base64')
export async function posters(s,lib,write,masked=true) {
 const {GlobalFonts,createCanvas,loadImage}=lib
 for(const [f,name] of [[sans,'Archivo'],[mono,'JetBrains Mono']]){
   try{GlobalFonts.register(decode(f),name)}catch{}
 }
 for(const [i,b] of bands.entries())art['band'+(i+1)]=await loadImage(decode(b))
 const c=createCanvas(1080,1440)
 for(const hide of (masked?[false,true]:[false])){
  const dir=hide?'隐藏型号/':''
  for(const p of sheets(s)){
    paint(c.getContext('2d'),s,p,hide)
    write(dir+p.name,c.toBuffer('image/png'))
    skillPoster(c.getContext('2d'),s,p,hide)
    write('分享版/'+dir+p.name,c.toBuffer('image/png'))
  }
 }
}
