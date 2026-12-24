import band1 from './art/band1.webp'
import band2 from './art/band2.webp'
export const ink='#191912', cream='#fff5d8', orange='#ff552a', blue='#234bc9', yellow='#ffdb4a'
export const sans='"Archivo","PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC",sans-serif'
export const mono='"JetBrains Mono","PingFang SC","Microsoft YaHei",monospace'
export const display='"Anton","Arial Narrow","PingFang SC","Microsoft YaHei",sans-serif'
export const art={}

export const bands=[band1,band2]
export async function prepareArt(){
 await Promise.all(bands.map(async(url,i)=>{const image=new Image();image.src=url;await image.decode();art['band'+(i+1)]=image}))
 await Promise.all(['450 42px Archivo','620 42px Archivo','500 24px "JetBrains Mono"'].map(f=>document.fonts.load(f)))
 await document.fonts.ready
}
export function drawCat(c,id,x,y,w) {
 const image=id<4?art.band1:art.band2
 const width=image.width/2,height=image.height/2
 c.drawImage(image,(id%2)*width,(Math.floor(id/2)%2)*height,width,height,x,y,w,w*height/width)
}
export function rect(c,x,y,w,h,color,r=0,stroke,width=3) {
  c.beginPath()
  if (r) c.roundRect(x,y,w,h,r)
  else c.rect(x,y,w,h)
  if (color) {c.fillStyle=color;c.fill()}
  if (stroke) {c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}
}
export function circle(c,x,y,r,color,stroke,width=3) {
  c.beginPath();c.arc(x,y,r,0,Math.PI*2)
  if (color) {c.fillStyle=color;c.fill()}
  if (stroke) {c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}
}
export function line(c,x1,y1,x2,y2,color=ink,width=3,dash=[]) {
  c.save()
  c.beginPath();c.lineWidth=width;c.setLineDash(dash)
  c.strokeStyle=color;c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke()
  c.restore()
}

export function font(c,size,face=sans,weight=800) {
  c.font=(face===display?400:Math.min(660,weight))+' '+size+'px '+face
}
export function text(c,value,x,y,size,opt={}) {
  const {face=sans,weight=800,color=ink,align='left',width=0,tracking=0,skew=0,fit=false}=opt
  c.save()
  c.translate(x,y)
  if (skew) c.transform(1,0,skew,1,0,0)
  c.textAlign=align;c.textBaseline='middle'
  c.fillStyle=color
  if ('letterSpacing' in c) c.letterSpacing=tracking+'px'
  font(c,size,face,weight)
  const len=c.measureText(String(value)).width
  if (len && width && (len>width || fit)) c.scale(width/len,1)
  c.fillText(String(value),0,0)
  c.restore()
}

export function logo(c,x,y,size,fg=ink,bg=cream) {
  c.save();c.translate(x,y);c.scale(size/66,size/66)
  rect(c,0,0,66,44,fg,8)
  rect(c,8,8,50,21,bg,10)
  circle(c,19,18,7,fg);circle(c,47,18,7,fg)
  circle(c,19,18,3,bg);circle(c,47,18,3,bg)
  line(c,17,37,49,37,bg,4)
  c.restore()
}
export function bars(c,values,x,y,w,h,fg,accent,gap=6,peak=values.indexOf(Math.max(...values))) {
  const max=Math.max(...values,1)
  const step=(w+gap)/values.length
  values.forEach((v,i)=>{
    const bh=v?Math.max(5,v/max*h):2
    rect(c,x+i*step,y+h-bh,Math.max(1,step-gap),bh,i===peak?accent:fg,Math.min(6,bh/2))
  })
}
