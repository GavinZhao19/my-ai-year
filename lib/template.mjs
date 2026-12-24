export const marker='<script type="application/json" id="report-data">null</script>'
export function page(template,s,extra={}){
  if(template.split(marker).length!==2)throw Error('需要空白年报模板。')
  const data=JSON.stringify({data:s?.data??null,...extra}).replaceAll('<','\\u003c').replaceAll('>','\\u003e').replaceAll('&','\\u0026')
  return template.replace(marker,()=>marker.replace('>null<',()=>'>'+data+'<'))
}
