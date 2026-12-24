import {readFileSync as read,existsSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {shareLink} from '../shared/share-link.mjs'
const target=new URL(shareLink.url)
assert.ok(target.protocol==='https:' && target.hash==='#skill' && !target.search && !target.username && !target.password)
assert.equal(typeof shareLink.preview,'boolean')
const dir='skills/my-ai-year'
for(const name of ['SKILL.md','scripts/year.mjs','scripts/run.mjs','scripts/package-lock.json','scripts/package.json','references/MEASUREMENT.md','agents/openai.yaml'])assert.ok(existsSync(join(dir,name)),name)
const meta=read(dir+'/SKILL.md','utf8')
assert.match(meta,/^---\nname: my-ai-year\ndescription: [^\n]+\n---\n/)
if(existsSync('dist/year.mjs'))assert.deepEqual(read(dir+'/scripts/year.mjs'),read('dist/year.mjs'))
const p=read('PROMPT.txt','utf8')
assert.ok(!/\.zip|https?:|\/Users\/|localhost|\.mjs|\bskill\b|my-ai-year|git clone|npm |\.\/|[A-Z]:\\|教程链接/i.test(p),'Prompt 不得依赖项目、网络链接或硬编码的个人路径')
assert.match(read('INSTALL.txt','utf8'),/https:\/\/github\.com\/[\w.-]+\/[\w.-]+/)
for(const title of ['年度成绩单','终端年报','AI 玩家图鉴'])assert.ok(p.includes(title)&&meta.includes(title))
console.log('技能文件齐备，独立指令无项目路径或安装依赖。')
import {coverage} from './coverage.mjs'
const {md,names,supported}=coverage(p)
for (const part of ['只有 total_tokens','requestId 或 uuid','1→9→4→1','sessions 和 archived_sessions','*.jsonl.zst','核对发现和读取的文件数','Qoder 项目及千问办公','已含缓存','缓存读写另加','不叠加压缩摘要','父子分叉快照','model.response.completed','gen_metadata','qwenwork.db','ZCode 查 model_usage'])assert.ok(p.includes(part),part)
assert.equal(read('COVERAGE.md','utf8'),md)
const page=read('index.html','utf8')
for (const file of ['PROMPT.txt','INSTALL.txt'])assert.ok(page.includes(JSON.stringify(read(file,'utf8').trim())))
assert.ok(page.includes("location.hash==='#skill'"))
if(target.hostname.endsWith('.github.io')){
 const user=target.hostname.split('.')[0]
 const project=target.pathname.split('/').filter(Boolean)[0]
 const sentence=read('INSTALL.txt','utf8').trim()
 const repo=sentence.match(/https:\/\/github\.com\/([a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+)/)?.[1]
 assert.equal(repo?.toLowerCase(),user+'/'+project.toLowerCase())
 assert.ok(sentence.includes('npx skills add https://github.com/'+repo+' --skill my-ai-year'))
 assert.ok(page.includes("location.hostname==='"+target.hostname+"'"))
 assert.ok(page.includes("==='"+target.pathname+"'"))
 const docs=read('README.md','utf8')
 assert.ok(docs.includes(sentence))
 for(const agent of ['codex','qoder'])assert.ok(docs.includes('npx skills add '+repo+' --skill my-ai-year -a '+agent))
}
assert.ok(read(dir+'/scripts/year.mjs','utf8').includes(shareLink.url))
console.log(names.length+' 项排查线索完整，覆盖全部 '+supported.length+' 个来源。')

assert.match(read('lib/scan.mjs','utf8'),/codexHomes\(home,env\)/)
assert.match(read('lib/codex-roots.mjs','utf8'),/\.local/)
assert.match(read(dir+'/references/MEASUREMENT.md','utf8'),/\.local\/codex-home/)
