import {font,ink,cream,yellow,rect,line,circle,bars,logo,text,mono,drawCat} from './draw.mjs'
import {short,shortDate,formatInt,pad} from '../shared/catalog.mjs'
import {percent} from '../shared/models.mjs'
import {label as until,formatNote as note,nice,dates,peaks as highlights} from '../shared/data.mjs'
import {toolsPerPage,rolesPerPage,modelsPerPage,awards,insight,kid,panel,count,totalPages,painted} from '../shared/ensemble.mjs'
const red='#d3361d',paper='#fff4d9'
const mid={align:'center'},right={align:'right'},heavy={weight:620},tech={face:mono,weight:500}
const pageNo=(s,o)=>o.pageTotal>1?'  ·  '+(o.page+1)+'/'+o.pageTotal:''
function foot(c,s,o,fg=ink,bg=paper){
 if(o.sharing)return
 line(c,48,1359,1032,1359,fg,3)
 logo(c,48,1381,49,fg,bg)
 text(c,'My AI Year',109,1400,31,{...heavy,skew:-.09,color:fg})
 text(c,note(s)+pageNo(s,o),1032,1400,25,{...right,color:fg,weight:470,width:680})
}
function peaks(c,s,y,color,sub){
 highlights(s).slice(0,2).forEach((r,i)=>{
   const x=48+510*i
   text(c,r.label,x,y-29,27,{weight:680,color:sub})
   text(c,r.name,x,y+23,48,{...heavy,color,width:212})
   text(c,r.amount,x+462,y+22,46,{...heavy,...right,color:sub,width:238})
 })
}
// All poster sizes are expressed in the same 1080 × 1440 coordinate system.
// Use natural-width text and a second line for long model names.
const quietPaper='#fffdf7',charcoal='#222623',gray='#64645f',salmon='#ac3c1d'
function put(c,value,x,y,sz,fill=charcoal,weight=450,align='left',limit=0){
 text(c,value,x,y,sz,{weight,color:fill,align,width:limit})
}
function measure(c,label,size,weight=450){
 font(c,size,undefined,weight)
 return c.measureText(label).width
}
function smallStar(c,x,y,fg,r=9) {
 c.save()
 c.translate(x,y);c.beginPath();c.moveTo(0,-r)
 for(let n=0;n<4;n++){
   c.quadraticCurveTo(0,0,r,0)
   c.rotate(Math.PI/2)
 }
 c.closePath();c.fillStyle=fg;c.fill();c.restore()
}
function masthead(c,s,o,label,fg,sub,mark){
 smallStar(c,77,65,mark,17)
 smallStar(c,94,48,mark,6)
 put(c,label,116,65,38,fg,560)
 const signature=o.alias?o.alias+'     /     ':''
 put(c,signature+until(s),1018,65,24,sub,440,'right',613)
}
function colophon(c,s,o,bg,fg,sub,rule) {
 if(o.sharing)return
 line(c,62,1350,1018,1350,rule,1.5)
 logo(c,62,1387,38,fg,bg)
 put(c,'My AI Year',114,1398,26,fg,570)
 put(c,note(s)+pageNo(s,o),1018,1398,23,sub,410,'right',660)
}
function featured(c,s,x,y,color,maxWidth=400,size=89) {
 put(c,short(s.total),x,y,size,color,620,'left',maxWidth)
}

function listedName(c,item,x,y,w,sz,fg,wt,lineSize=22){
 if(measure(c,item,sz,wt)<=w*1.09||!item.includes(' ')){
    put(c,item,x,y,sz,fg,wt,'left',w)
    return
 }
 const words=item.split(' ')
 let best=1,bestWidth=Infinity
 const small=Math.min(sz,lineSize)
 for(let i=1;i<words.length;i++){
   const a=measure(c,words.slice(0,i).join(' '),small,wt)
   const b=measure(c,words.slice(i).join(' '),small,wt)
   if(Math.max(a,b)<bestWidth){best=i;bestWidth=Math.max(a,b)}
 }
 put(c,words.slice(0,best).join(' '),x,y-small*.51,small,fg,wt,'left',w)
 put(c,words.slice(best).join(' '),x,y+small*.51,small,fg,wt,'left',w)
}
export function score(c,s,o,light=true){
 const bg=light?'#fcfbf6':'#161a21',fg=light?'#202427':'#f4f2eb'
 const sub=light?'#646760':'#a7aebc',rule=light?'#deded6':'#363c46'
 const tone=light?['#ac4228','#156952','#4a54a0']:['#ffb08a','#93ddc0','#b7bcff']
 const well=light?'#f0efe9':'#222730'
 const p=o.page||0,{tools,roles,models}=panel(s,p)
 rect(c,0,0,1080,1440,bg)
 masthead(c,s,o,'年度成绩单',fg,sub,tone[0])
 featured(c,s,57,193,fg,510,96)
 const size=Math.min(510,measure(c,short(s.total),96,620))
 put(c,'Token',57+size+18,217,31,sub,430)
 if(s.hasMonths){
 bars(c,s.months,695,143,323,89,light?'#ccc9c0':'#4a505e',tone[0],10)
 put(c,'1 月',695,264,21,sub)
 put(c,'12 月',1018,264,21,sub,430,'right')
 }else{
   ;[['模型',s.knownModels,tone[2]],['角色',s.knownAgents,tone[1]]].forEach(([n,v,color],i)=>{
     const y=153+72*i
     put(c,n+'覆盖',702,y,23,sub,460)
     put(c,v?percent(v,s.total):'—',1018,y,24,color,490,'right')
     rect(c,702,y+24,316,9,rule,4)
     if(v)rect(c,702,y+24,Math.max(4,316*v/s.total),9,color,4)
   })
 }
 put(c,dates(s),62,273,25,sub,420,'left',590)
 rect(c,62,324,956,94,well,16)
 line(c,540,346,540,396,rule,2)
 highlights(s).slice(0,2).forEach((r,i)=>{
   const x=88+478*i
   put(c,r.label,x,370,25,sub,450)
   put(c,r.name,x+116,370,29,fg,510,'left',132)
   put(c,r.amount,x+424,370,31,tone[0],550,'right',151)
 })
 function heading(label,x,y,color){
   circle(c,x+5,y,5,color)
   put(c,label,x+25,y,28,fg,540)
 }
 function rows(data,x,top,step,offset,color){
   if(!data.length){put(c,offset?'见前页':'未识别',x,top,27,sub);return}
   data.forEach((r,i)=>{
     const win=!offset&&!i&&r.total!=null
     const y=top+i*step
     const amt=nice(r.total)
     const amtWidth=Math.min(142,measure(c,amt,win?31:27,win?560:440))
     if(win)smallStar(c,x+13,y,color,12)
     else put(c,pad(offset+i+1),x,y,21,sub,410)
     listedName(c,r.name,x+43,y,452-43-amtWidth-14,win?33:28,win?color:fg,win?590:420,step<43?18:step<46?20:22)
     put(c,amt,x+452,y,win?31:27,win?color:fg,win?560:440,'right',142)
   })
 }
 heading('Harness     /     '+count(s.ranks.length)+' 款',62,486,tone[0])
 heading('Agent 角色     /     '+count(s.agents.length)+' 种',566,486,tone[1])
 const sparse=Math.max(tools.length,roles.length)<=4
 const tableTop=sparse?568:Math.max(tools.length,roles.length)===8?540:548
 rows(tools,62,tableTop,sparse?70:tools.length===8?39:tools.length===7?44:49,toolsPerPage*p,tone[0])
 rows(roles,566,tableTop,sparse?60:roles.length>=7||tools.length===8?39:roles.length===6?44:49,rolesPerPage*p,tone[1])
 if(roles.length<=7&&s.children!=null)put(c,kid(s),566,roles.length===7?816:794,roles.length>4?23:25,sub,410,'left',441)
 line(c,62,848,1018,848,rule,1.5)
 heading('模型     /     '+count(s.models.length)+' 款',62,903,tone[2])
 if(roles.length===8&&s.children!=null)put(c,'子 Agent '+formatInt(s.children),1018,486,21,sub,400,'right',189)
 if(models.length)put(c,insight(s),1018,903,24,sub,400,'right',532)
 if(models.length>0&&models.length<=6){
   const step=Math.min(100,354/Math.max(models.length-1,1))
   models.forEach((m,i)=>{
      const y=(models.length<=4?995:963)+i*step,win=!i&&!p&&m.total!=null
      if(win)smallStar(c,75,y,tone[2],12)
      else put(c,pad(p*modelsPerPage+i+1),62,y,22,sub,420)
      listedName(c,m.name,105,y,356,win?33:30,win?tone[2]:fg,win?590:430)
      if(m.total!=null){
       rect(c,479,y-7,216,14,rule,6)
       if(m.total)rect(c,479,y-7,Math.max(3,216*m.total/s.topModel.total),14,win?tone[2]:'#939ac1',5)
       put(c,percent(m.total,s.total),1018,y,25,sub,440,'right',110)
      }
      put(c,nice(m.total),883,y,30,win?tone[2]:fg,win?560:440,'right',166)
   })
   colophon(c,s,o,bg,fg,sub,rule)
   return
 }
 const half=Math.ceil(models.length/2)
 const step=Math.min(68,353/Math.max(half-1,1))
 rows(models.slice(0,half),62,961,step,modelsPerPage*p,tone[2])
 if(half<models.length)rows(models.slice(half),566,961,step,modelsPerPage*p+half,tone[2])
 colophon(c,s,o,bg,fg,sub,rule)
}

export function geek(c,s,o){
 const fg='#baffe4',cyan='#81cfff',bg='#0c1c22'
 rect(c,0,0,1080,1440,bg)
 text(c,'$ usage --year '+s.year,46,79,65,{...tech,color:fg,width:s.kind==='demo'&&!s.hasMonths?685:715})
 text(c,s.kind==='demo'?'示例 '+s.through:s.through,1032,80,32,{...tech,...right,color:cyan,width:258})
 text(c,short(s.total)+' TOKENS',43,213,97,{color:fg,...heavy,width:989})
 text(c,'// '+count(s.ranks.length)+' HARNESS    '+count(s.agents.length)+' AGENT ROLES    '+count(s.models.length)+' MODELS',49,319,38,{...tech,color:cyan,width:978})
 if(s.hasDays){
   const offset=new Date(Date.UTC(s.year,0,1)).getUTCDay(),max=Math.max(...s.days)
   s.days.forEach((v,i)=>rect(c,49+18*Math.floor((i+offset)/7),379+18*((i+offset)%7),15,15,v?'#6affb3'+Math.floor(66+189*Math.sqrt(v/max)).toString(16):'#25363c',2))
 }else if(s.hasMonths){
   text(c,'//  MONTHLY TOTALS',48,449,29,{...tech,color:fg})
   text(c,'仅有月度数据',1032,449,27,{...tech,...right,color:cyan})
 }
 if(s.hasMonths){
 bars(c,s.months,48,550,981,180,'#62cfad',cyan,10)
 s.months.forEach((v,i)=>text(c,pad(i+1),84+82.5*i,763,26,{...tech,...mid,color:v?fg:'#7b9297'}))

 }else{
   const split=(rows,x,title)=>{
    rect(c,x,381,475,360,'#142b32',15)
    text(c,title,x+25,427,28,{...tech,color:cyan,width:418})
    line(c,x+25,461,x+450,461,'#315159',2)
    if(!rows.length)put(c,'未识别',x+25,516,24,'#99babc')
    for(const [i,r] of rows.slice(0,5).entries()){
      const y=495+i*50,color=i===0?fg:'#d0e1df'
      listedName(c,r.name,x+23,y,271,27,color,450)
      put(c,nice(r.total),x+450,y,26,color,470,'right',135)
    }
   }
   split(s.models,48,'MODELS'+(s.models.length>5?'  5 / '+s.models.length+' · 详见成绩单':''))
   split(s.agents,557,'AGENT ROLES'+(s.agents.length>5?'  5 / '+s.agents.length:''))
   text(c,'// HARNESS',48,795,26,{...tech,color:cyan})
   text(c,'未提供逐日与逐月明细',1032,795,23,{...right,color:'#98b7ba',weight:460})
 }
 const team=panel(s,o.page).tools
 if(!team.length)text(c,'Harness 未识别',48,904,33,{...tech,color:fg})
 team.forEach((r,i)=>{
   const y=!s.hasMonths?853+i*Math.min(84,290/Math.max(team.length-1,1)):team.length===8?818+44*i:team.length===7?824+49*i:837+56*i
   const best=!i&&!o.page&&r.total!=null
   text(c,r.name,48,y,32,{...tech,color:fg,width:321,weight:best?610:460})
   if(r.total)rect(c,384,y-12,Math.max(3,300*r.total/s.main.total),24,best?cyan:fg,2)
   text(c,nice(r.total),918,y,28,{...tech,...right,color:cyan,width:213})
   text(c,r.total==null?'—':percent(r.total,s.total),1032,y,28,{...tech,...right,color:cyan,width:102})
 })
 peaks(c,s,1248,fg,cyan)
 foot(c,s,o,fg,bg)
}

export function album(c,s,o){
 const bg='#bedcf6'
 rect(c,0,0,1080,1440,bg)
 text(c,'AI 玩家图鉴',44,104,77,{...heavy,tracking:-2})
 text(c,until(s),1025,66,30,{...right,width:443,weight:530})
 text(c,short(s.total)+' TOKENS',1025,132,42,{...right,width:478,weight:620})
 const team=panel(s,o.page).tools, dense=team.length>=7
 const h=dense?180:team.length>4?238:team.length>2?346:444
 const gap=dense?15:20
 const large=team.length===1
 if(!team.length)text(c,'缺少 Harness 明细',540,572,39,{...mid})
 team.forEach((r,i)=>{
   const x=45+(i%2)*505,y=209+Math.floor(i/2)*(h+gap)
   const w=large?985:480
   rect(c,x+7,y+9,w,h,ink,18)
   rect(c,x,y,w,h,!i&&!o.page&&r.total!=null?yellow:paper,18,ink,4)
   const a=large?310:dense?91:h>260?145:107
   drawCat(c,(i+1+o.page*toolsPerPage)%8,x+w-a-14,y+7,a)
   text(c,'#'+pad(i+1+o.page*toolsPerPage)+(r.activeDays==null?'':'    '+r.activeDays+' 天'),x+22,y+(dense?28:41),dense?24:28,{...tech,width:w-a-40})
   text(c,r.name,x+20,y+h*(dense?.398:.43),large?67:dense?37:43,{...heavy,width:w-42-a})
   text(c,nice(r.total),x+20,y+h*.65,large?58:dense?34:39,{...heavy,color:red,width:w-46})
   const detail=[r.first?'首次记录 '+shortDate(r.first):'',r.modelCount?r.modelCount+' 款模型':'型号未识别'].filter(Boolean).join('  /  ')
   text(c,detail,x+20,y+h-(dense?24:32),dense?22:25,{width:w-42,weight:520})
 })
 if(team.length>1&&team.length%2===1){
  const x=550,y=209+Math.floor(team.length/2)*(h+gap)
  rect(c,x,y,480,h,'#d6e9fb',18,ink,3)
  highlights(s).forEach((v,i)=>{
    const yy=y+h*(.27+i*.46)
    text(c,v.label,x+20,yy,24,{weight:510})
    text(c,v.name,x+149,yy,27,{weight:570,width:132})
    text(c,v.amount,x+457,yy,30,{weight:590,width:159,...right})
  })
  line(c,x+20,y+h/2,x+456,y+h/2,'#92b0c5',1.7)
 }
 const all=awards(s)
 text(c,'年度成就   '+all.filter(a=>a[0]).length+' / 6',46,1033,46,{...heavy})
 text(c,count(s.models.length)+' 款模型  ·  '+count(s.agents.length)+' 种角色',1029,1034,29,{...right,weight:560})
 all.forEach(([hit,n,v,goal],i)=>{
  const x=45+(i%3)*336,y=1089+Math.floor(i/3)*123
  rect(c,x,y,318,106,hit?ink:'#daebf7',11)
  text(c,(hit?'★ ':'○ ')+n,x+159,y+33,30,{...mid,weight:570,color:hit?yellow:'#52677b',width:291})
  text(c,hit?v:'目标 '+goal,x+159,y+77,24,{...mid,weight:490,width:294,color:hit?cream:ink})
 })
 foot(c,s,o,ink,bg)
}

export const titles=['年度成绩单','终端年报','AI玩家图鉴']
export function sheets(s) {
 return titles.flatMap((title,index)=>{
  const count=totalPages(s,index)
  return Array.from({length:count},(_,page)=>({index,title,page,pageTotal:count,
     name:pad(index+1)+'-'+title+(page?'-'+pad(page+1):'')+'.png'}))
 })
}
export function paint(c,s,opts,hide=false) {
 c.save()
 try{[score,geek,album][opts.index](c,painted(s,hide),opts)}
 finally{c.restore()}
}
