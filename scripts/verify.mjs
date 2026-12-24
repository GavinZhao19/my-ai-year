import {resolve,join,basename} from 'node:path'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const dir=process.argv[2]
if(!dir)throw Error('请指定含原图和核对记录的年报目录。')
const read=n=>readFileSync(join(resolve(dir),n))
const report=JSON.parse(read('用量汇总.json')),audit=JSON.parse(read('核对记录.json'))
const html=read('我的AI年报.html').toString()
const page=JSON.parse(/id="report-data">(.+?)<\/script>/.exec(html)[1])
assert.deepEqual(page.data,report)
assert.ok(!report.sample && report.total>0 && audit.method==='local-v6')
const sha=b=>createHash('sha256').update(b).digest('hex')
assert.equal(sha(JSON.stringify(report)),audit.digest)
const sum=rs=>rs.reduce((a,b)=>a+b,0)
const days={},months=Array(12).fill(0)
const count=report.total
assert.equal(sum(report.harness.map(x=>x.tokens)),count)
assert.equal(sum(audit.sources.map(x=>x.total)),count)
for(const row of report.harness){
 const daily=report.harnessDays[row.name]
 assert.equal(sum(Object.values(daily)),row.tokens)
 for(const [d,n] of Object.entries(daily)){
  days[d]=(days[d]||0)+n
  months[Number(d.slice(5,7))-1]+=n
 }
}
assert.deepEqual(days,report.days)
assert.deepEqual(months,audit.months)
assert.deepEqual(Object.entries(days).sort(([a,v],[b,w])=>w-v||a.localeCompare(b))[0],audit.peakDay)
assert.deepEqual([months.indexOf(Math.max(...months))+1,Math.max(...months)],audit.peakMonth)
for(const key of ['roles','models']){
 const rows=report[key]||[]
 assert.ok(sum(rows.map(r=>r.tokens))<=count)
 assert.ok(rows.every((v,i)=>!i||rows[i-1].tokens>=v.tokens))
}
assert.ok(Object.keys(audit.png).length>=3)
for(const [n,digest] of Object.entries(audit.png)){
 assert.equal(n,basename(n))
 const img=read(n)
 assert.equal(img.readUInt32BE(16),1080);assert.equal(img.readUInt32BE(20),1440)
 assert.equal(sha(img),digest)
 assert.equal(img.toString('base64'),page.images[n])
}
if(audit.share){
 assert.deepEqual(audit.share,page.audit.share)
 assert.deepEqual(Object.keys(audit.png),Object.keys(audit.share.png))
 const address=new URL(audit.share.url)
 assert.ok(address.protocol==='https:' && !address.search && !address.username && !address.password && address.hash==='#skill')
 for (const [name,d] of Object.entries(audit.share.png)){
   const qr=read('分享版/'+name)
   assert.equal(qr.readUInt32BE(16),1080);assert.equal(qr.readUInt32BE(20),1440)
   assert.equal(sha(qr),d)
   assert.notEqual(d,audit.png[name])
   assert.equal(qr.toString('base64'),page.images['分享版/'+name])
   for(const key of ['隐藏型号/','分享版/隐藏型号/']) {
     const bytes=Buffer.from(page.images[key+name],'base64')
     assert.equal(bytes.readUInt32BE(16),1080);assert.equal(bytes.readUInt32BE(20),1440)
   }
 }
}
console.log('本次合计 '+count+' Token，逐日、逐月、按工具以及网页内嵌原图一致。')
