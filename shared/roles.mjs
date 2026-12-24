export const roles=Object.freeze({main:'主 Agent',worker:'Worker',explorer:'Explorer',plan:'Plan',reviewer:'Reviewer',workflow:'Workflow Subagent',executor:'Executor',code_reviewer:'Code Reviewer',general:'General Purpose',build:'Build',search:'Search',research:'Research',other:'子 Agent · 自定义',child:'子 Agent · 未标角色'})
export function roleFor(type) {
  if(typeof type!=='string'||!type.trim())return 'child'
  const tag=type.trim().toLowerCase().replaceAll('_','-')
  if(tag==='workflow-subagent')return 'workflow'
  if(tag==='oh-my-claudecode:executor'||tag==='executor')return 'executor'
  if(tag==='oh-my-claudecode:code-reviewer'||tag==='code-reviewer')return 'code_reviewer'
  if(tag==='general-purpose')return 'general'
  if(tag==='explore')return 'explorer'
  if(tag==='default')return 'child'
  return Object.hasOwn(roles,tag)&&tag!=='main'?tag:'other'
}
export function crewStats(sources){
  const counts=new Map(),skills=new Set()
  let children=0
  for(const x of sources){
    for(const [k,n] of Object.entries(x.roles||{}))if(n)counts.set(k,(counts.get(k)||0)+n)
    children+=x.children||0
    for(const n of x.skills||[])skills.add(n)
  }
  const rows=[...counts].map(([id,total])=>({id,name:roles[id],total})).sort((a,b)=>b.total-a.total||a.id.localeCompare(b.id))
  const agents=rows.filter(r=>!['other','child'].includes(r.id))
  return {agents,roleRows:rows,topAgent:agents[0],children,skillCount:skills.size,knownAgents:agents.reduce((v,r)=>v+r.total,0)}
}
