// Only these public names can cross the boundary between logs and the studio.
export const TOOLS = Object.freeze({
  codex: 'Codex', claude: 'Claude Code', qodercli: 'Qoder CLI', qodercli_cn: 'Qoder CN',
  qoder: 'Qoder Desktop', qoderwork: 'QoderWork', gemini: 'Gemini CLI', antigravity: 'Antigravity',
  gemini_group: 'Gemini / Antigravity',
  hermes: 'Hermes', deepseek_harness: 'DeepSeek Harness', pi: 'Pi', prime_agent: 'Prime Agent',
  opencode: 'OpenCode', mimocode: 'MiMoCode', openclaw: 'OpenClaw', openharness: 'OpenHarness', qwencode: 'Qwen Code',
  kimicode: 'Kimi Code', workbuddy: 'WorkBuddy', workbuddy_ai: 'WorkBuddy Intl.', qwenwork: '千问办公',
  codebuddy: 'CodeBuddy Code', cmdcode: 'Command Code', musecode: 'Muse Code',
  copilot_cli: 'Copilot CLI', cursor: 'Cursor', grok: 'Grok Build', minimax: 'MiniMax Code',
  zcode: 'ZCode', other: '其他工具'
})
export const VERSION = 1
export const HOUR_CUT = 4
export const pad = n => String(n).padStart(2, '0')
export const formatInt = n => Number(n).toLocaleString('en-US')
export function compact(n, digits = 2) {
  let unit = '', scale = 1
  if (n >= 1e12) { unit = '万亿'; scale = 1e12 }
  else if (n >= 1e8) { unit = '亿'; scale = 1e8 }
  else if (n >= 1e4) { unit = '万'; scale = 1e4 }
  const rounded=Number((n / scale).toFixed(digits))
  if (rounded>=10000 && (unit==='万' || unit==='亿')) return {value:'1',unit:unit==='万'?'亿':'万亿'}
  return { value: String(rounded), unit }
}
export function short(n) {
  const { value, unit } = compact(n)
  return value + unit
}
export const shortDate = date => date ? Number(date.slice(5, 7)) + ' 月 ' + Number(date.slice(8)) + ' 日' : '暂无'
export const sum = a => a.reduce((s,x) => s+x, 0)
export const zeros = n => Array(n).fill(0)
export function dayOfYear(year, index) {
  return new Date(Date.UTC(year, 0, index + 1)).toISOString().slice(0,10)
}
export function validDate(key, year) {
  if (typeof key !== 'string' || key.length !== 10 || !key.startsWith(year + '-')) return false
  const d = new Date(key + 'T00:00:00Z')
  return Number.isFinite(+d) && d.toISOString().slice(0,10) === key
}
export const dayIndex = date => (Date.parse(date + 'T00:00:00Z') - Date.UTC(Number(date.slice(0,4)),0,1)) / 86400000
export function nightRank(hhmm) {
  const hour = Number(hhmm.slice(0,2))
  return (hour < HOUR_CUT ? hour + 24 : hour) * 60 + Number(hhmm.slice(3))
}
export function later(a,b) {
  if (!a || !b) return b || a || null
  const diff = nightRank(a.time) - nightRank(b.time)
  return (diff > 0 || (diff === 0 && a.date >= b.date)) ? a : b
}
export const peakIndex = a => a.length && Math.max(...a) > 0 ? a.indexOf(Math.max(...a)) : -1
