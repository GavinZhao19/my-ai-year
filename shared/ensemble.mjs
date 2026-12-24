import {formatInt,short,pad} from './catalog.mjs'
import {percent} from './models.mjs'
export const count=n=>n||'—'
export const kid=s=>s.children==null?'子 Agent 数未知':'已识别 '+formatInt(s.children)+' 个子 Agent'
export function painted(s,masked=false){
 if(!masked)return s
 const models=s.models.map((m,i)=>({...m,name:'模型 '+pad(i+1)}))
 return {...s,models,masked:true,topModel:models[0]}
}
export function awards(s){
  const n=s.models.filter(m=>m.total>=1e9).length
 if(s.total<1e10&&s.models.length<10&&s.ranks.length<5&&s.streak<30&&s.peakValue<1e8){
  return [
    [s.total>=1e8,'破亿记录',short(s.total)+' Token','累计 1 亿'],
    [s.models.length>=3,'多模型玩家',s.models.length+' 款模型','使用 3 款模型'],
    [s.ranks.length>=2,'跨平台玩家',s.ranks.length+' 款 Harness','使用 2 款工具'],
    [s.agents.length>=2,'多角色协作',s.agents.length+' 种角色','使用 2 种角色'],
    [s.children>=10,'协作小队',formatInt(s.children)+' 个子 Agent','10 个子 Agent'],
    [s.peakValue>=1e7,'千万峰值',short(s.peakValue??0)+' Token','单日达千万']
  ]
 }
 return [
   [s.total>=1e10,'百亿俱乐部',short(s.total)+' Token','累计 100 亿'],
   [s.models.length>=10,'模型收藏家',s.models.length+' 款模型','使用 10 款模型'],
   [s.ranks.length>=5,'跨平台玩家',s.ranks.length+' 款 Harness','使用 5 款工具'],
   [n>=5,'十亿常客',n+' 款模型各达十亿','5 款各达十亿'],
   [s.streak>=30,'长期主义者',s.streak+' 天连续记录','连续 30 天有记录'],
   [s.peakValue>=1e8,'单日破亿',short(s.peakValue??0)+' Token','一天达到 1 亿']
  ]
}
export function insight(s){
 const n=s.models.filter(m=>m.total>=1e9).length
 if(n>=2)return n+' 款模型，各自跑过 10 亿 Token'
 if(s.topModel?.total)return '第一名占全年用量的 '+percent(s.topModel.total,s.total)
 return ''
}

export const toolsPerPage=8,rolesPerPage=8,modelsPerPage=20
export const totalPages=(s,i)=>Math.max(1,Math.ceil(s.ranks.length/toolsPerPage),i?0:Math.ceil(s.models.length/modelsPerPage),i?0:Math.ceil(s.agents.length/rolesPerPage))
export function panel(s,p){
 return {tools:s.ranks.slice(p*toolsPerPage,(p+1)*toolsPerPage),roles:s.agents.slice(p*rolesPerPage,(p+1)*rolesPerPage),models:s.models.slice(p*modelsPerPage,(p+1)*modelsPerPage)}
}
