import { Collector, clock, usage, weight } from '../lib/collect.mjs'
import { validateYear, readReport } from './report.mjs'
import { VERSION, validDate } from './catalog.mjs'

// Small RFC 4180 reader, including escaped quotes, BOM, CRLF and quoted commas.
export function* csvLines(text) {
  let line=[], cell='', quoted=false
  for(let i=text.charCodeAt(0)===65279?1:0;i<text.length;i++){
    const ch=text[i]
    if(quoted){
      if (ch==='"' && text[i+1]==='"') { cell+='"'; i++ }
      else if (ch==='"') quoted=false
      else cell+=ch
    }else if(ch==='"'&&!cell)quoted=true
    else if(ch===','){line.push(cell.trim());cell=''}
    else if(ch==='\n'||ch==='\r'){
      if (ch==='\r' && text[i+1]==='\n')i++
      line.push(cell.trim());if(line.some(Boolean))yield line
      line=[];cell=''
    }else cell+=ch
    if(line.length>=256 || cell.length>1e6) throw new Error('CSV 列过长或列数异常。')
  }
  if(quoted)throw new Error('CSV 引号没有闭合。')
  if(cell||line.length){line.push(cell.trim());if(line.some(Boolean)) yield line}
}
export function cursorCSV(text, {year,zone=Intl.DateTimeFormat().resolvedOptions().timeZone,now=new Date(),through}={}) {
  const toLocal=clock(zone),today=toLocal(now)[0]
  const thisYear=Number(today.slice(0,4))
  year=validateYear(year??thisYear)
  through??=year===thisYear?today:year+'-12-31'
  if (!validDate(through,year)) throw new Error('截止日必须是所选年份内的有效日期。')
  if(through>today)throw new Error('截止日不能晚于今天。')
  if (year>thisYear) throw new Error('请使用今年或更早的记录。')
  const sink=new Collector('cursor',{toLocal,year,through,until:+now})
  const rows=csvLines(text)
  const headers=rows.next().value?.map(x=>x.toLowerCase())||[]
  const keys=['date','input (w/o cache write)','output tokens','cache read','input (w/ cache write)','total tokens']
  const indices=keys.map(k=>headers.indexOf(k))
  const modelColumn=headers.indexOf('model')
  if(indices[0]<0 || (indices[5]<0 && (indices[1]<0 || indices[2]<0))) throw new Error('请使用 Cursor Dashboard 的用量 CSV，要有 Date 和 Token 列。')
  const count=s=>{
    if(!s || s==='-')return 0
    if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(s))throw new Error('Invalid token count')
    const num=Number(s.replaceAll(',',''))
    if(!Number.isSafeInteger(num)||num<0)throw new Error('Invalid token count')
    return num
  }
  sink.stats.files=1
  for(const row of rows) {
    try {
      const [at,input,output,read,write,total]=indices.map(n=>row[n])
      const fields=usage(count(input),count(output),count(read),count(write))
      const all=count(total)
      if (total && total !== '-' && all!==weight(fields)) {
        // A provider total is authoritative. Inconsistent splits stay unclassified.
        fields.input=fields.output=fields.write=fields.read=0
        fields.other=all
      }
      sink.put({time:at,fields,model:row[modelColumn]})
    }catch {sink.stats.invalid++}
  }
  return readReport({version:VERSION,year,zone,kind:'local',through,sources:[sink.finish()]})
}

export function combineCursor(base,extra) {
  const input=readReport(extra)
  const source=input.sources.find(x=>x.id==='cursor')
  if (!source || !source.events) throw new Error('CSV 中没有 '+input.year+' 年可识别的 Token 记录。')
  if (!base || base.kind!=='local')return input
  if (base.year!==input.year || base.zone!==input.zone) throw new Error('两份数据的年份和时区必须一致。')
  return readReport({...base, through:[base.through,input.through].sort().at(-1),
    sources:[...base.sources.filter(x=>x.id!=='cursor'),source]})
}
