import qrcode from 'qrcode-generator'
import {shareLink} from '../shared/share-link.mjs'
import {formatNote} from '../shared/data.mjs'
import {painted} from '../shared/ensemble.mjs'
import {line,logo,rect,text} from '../web/draw.mjs'
import {paint} from '../web/ensemble.mjs'

// Deliberately no arguments. Do not encode a report, path, identifier, or tracking parameters.
function installationCode(){
 const {url}=shareLink
 const u=new URL(url)
 if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash!=='#skill'||u.href!==url)
   throw Error('请配置不带查询参数的固定 HTTPS 安装页地址。')
 const qr=qrcode(0,'M')
 qr.addData(url,'Byte');qr.make()
 const modules=qr.getModuleCount(),size=modules+8
 const step=Math.floor(206/size)
 if(step<4)throw Error('安装页地址过长。请改用更短的固定地址。')
 return {qr,modules,step,side:step*size}
}
const code=installationCode()
const palette=[
 ['#fcfbf6','#202427','#616860','#d4d7cd','#ac4228'],
 ['#0c1c22','#baffe4','#a3c5d0','#365a61','#81cfff'],
 ['#bedcf6','#191912','#344b5b','#708d9d','#191912']
]
export function skillPoster(c,s,p,hide){
 const [bg,fg,sub,rule,accent]=palette[p.index]
 const {qr,modules,step,side}=code
 rect(c,0,0,1080,1440,bg)
 // Repaint at vector resolution. Leave space for the QR without touching the last line of a full list.
 c.save()
 c.translate(48.6,-15);c.scale(.91,.91)
 paint(c,s,{...p,sharing:true},hide)
 c.restore()
 const x=p.index===0?105:91
 const left=1080-109-side,top=1326-Math.floor(side/2)
 line(c,x,1210,1080-x,1210,rule,2)
 const max=left-x-19
 logo(c,x,1248,38,fg,bg)
 text(c,'My AI Year',x+51,1260,27,{weight:610,color:fg})
 if(shareLink.preview) text(c,'预览码 · 入口待上线',x+241,1260,23,{color:accent,weight:520})
 text(c,'扫码生成你的 AI 年报',x,1324,40,{weight:570,color:fg,width:max})
 const pager=p.pageTotal>1?'  ·  '+(p.page+1)+'/'+p.pageTotal:''
 text(c,formatNote(painted(s,hide))+pager,x,1386,23,{weight:430,color:sub,width:max})
 // Draw exact module boundaries, including a four-module white quiet zone on every side.
 rect(c,left,top,side,side,'#ffffff')
 for(let r=0;r<modules;r++)for(let j=0;j<modules;j++){
   if(qr.isDark(r,j))rect(c,left+(j+4)*step,top+(r+4)*step,step,step,'#000000')
 }
}
