import fs from 'node:fs'
import path from 'node:path'
import { pipeline } from 'node:stream/promises'
import * as zlib from 'node:zlib'

export const isFile = file => fs.lstatSync(file, {throwIfNoEntry:false})?.isFile() ?? false
export function filesUnder(folder, accept, depth=6, bad=()=>{}) {
  const files=[]
  function walk(dir, left) {
    let items
    try {
      if (!fs.lstatSync(dir,{throwIfNoEntry:false})?.isDirectory()) return
      items=fs.readdirSync(dir,{withFileTypes:true})
    } catch { bad(); return }
    for (const item of items) {
      if (item.isSymbolicLink()) continue
      const file=path.join(dir,item.name)
      if (item.isDirectory() && left && !['tool-results','tool_outputs','tool-outputs','node_modules','.git','attachments','artifacts'].includes(item.name)) walk(file,left-1)
      else if (item.isFile() && accept(file,item.name)) files.push(file)
    }
  }
  walk(folder,depth)
  return files.sort()
}

export function readSmall(file,limit=32*1024*1024) {
  const stat=fs.lstatSync(file)
  if (!stat.isFile() || stat.size>limit) throw new Error('File size or type')
  return JSON.parse(fs.readFileSync(file,'utf8'))
}

// Byte-based framing avoids decoding long transcripts, images and tool output as strings.
export async function readRecords(file, wanted, receive, stats) {
  const LINE_LIMIT=48*1024*1024
  let pending=[], length=0, overflow=false
  function parse(buf) {
    if (!buf.length) return
    if (wanted && !wanted(buf)) return
    try { receive(JSON.parse(buf.toString('utf8'))) }
    catch { stats.invalid++ }
  }
  function feed(buf) {
    let start=0
    while(start < buf.length) {
      const stop=buf.indexOf(10,start)
      const part=buf.subarray(start,stop<0?buf.length:stop)
      length+=part.length
      if (!overflow && length>LINE_LIMIT) { pending=[]; overflow=true; stats.invalid++ }
      if (stop<0) {
        if (!overflow) pending.push(part)
        break
      }
      if (!overflow) parse(pending.length ? Buffer.concat([...pending,part],length) : part)
      pending=[]
      overflow=false
      length=0
      start=stop+1
    }
  }
  const size=fs.statSync(file).size
  if (/\.gz$/.test(file)) {
    await pipeline(fs.createReadStream(file),zlib.createGunzip(),async input=>{
      for await(const buf of input)feed(buf)
    })
  } else if (/\.zst(d)?$/.test(file)) {
    if (!zlib.zstdDecompressSync) throw new Error('Node.js 22.15+ with Zstandard is required')
    if (size<=16*1024*1024) {
      // DeepSeek appends independent frames. Node's Zstd transform stops at frame one.
      const raw=fs.readFileSync(file)
      let cursor=0
      while (cursor<raw.length) {
        let decoded
        try {
          decoded=zlib.zstdDecompressSync(raw.subarray(cursor),{info:true,maxOutputLength:64*1024*1024})
        } catch (err) {
          if (err.code!=='ERR_BUFFER_TOO_LARGE') throw err
          cursor=await streamFrame(file,cursor,feed)
          continue
        }
        if (!decoded.engine.bytesWritten) throw new Error('Incomplete frame')
        cursor+=decoded.engine.bytesWritten
        feed(decoded.buffer)
      }
    } else {
      let cursor=0
      while (cursor<size) cursor=await streamFrame(file,cursor,feed)
    }
  } else if (size<=8*1024*1024) {
    feed(fs.readFileSync(file))
  } else {
    for await (const buf of fs.createReadStream(file,{highWaterMark:512*1024})) feed(buf)
  }
  if (!overflow && length) parse(Buffer.concat(pending,length))
}
async function streamFrame(file, start, feed) {
  const decoder=zlib.createZstdDecompress({chunkSize:128*1024})
  await pipeline(fs.createReadStream(file,{start,highWaterMark:256*1024}),decoder,
    async input => { for await(const buf of input) feed(buf) })
  if (!decoder.bytesWritten) throw new Error('Incomplete frame')
  return start+decoder.bytesWritten
}
