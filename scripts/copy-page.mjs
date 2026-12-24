import {shareLink} from '../shared/share-link.mjs'
import {readFileSync as read,writeFileSync} from 'node:fs'
import {coverage} from './coverage.mjs'
const address=new URL(shareLink.url)
const contents={p:read('PROMPT.txt','utf8').trim(),s:read('INSTALL.txt','utf8').trim()}
const {md,names,supported}=coverage(contents.p)
writeFileSync('COVERAGE.md',md)
const json=JSON.stringify(contents).replaceAll('<','\\u003c')
writeFileSync('index.html',read('scripts/index.template.html','utf8').replaceAll('__HOST__',address.hostname).replaceAll('__PATH__',address.pathname).replaceAll('__HINTS__',String(names.length)).replaceAll('__READERS__',String(supported.length)).replace('__COPY__',()=>json))
