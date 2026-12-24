
// Explicit model-like forms only. Never echo arbitrary account / router / deployment labels.
const families=[
  /^(?:gpt-\d{1,2}(?:\.\d{1,2})?(?:o)?|o[1-9]|codex)(?:-(?:sol|astra|codex|mini|chat|turbo|latest|max|nano|pro|spark|preview|high|low|medium|lite|fast|thinking)){0,4}$/,
  /^claude-(?:(?:opus|haiku|sonnet)-\d{1,2}(?:[-.]\d{1,2})?|\d{1,2}(?:[-.]\d{1,2})?-(?:opus|haiku|sonnet))(?:-(?:thinking|high|low|medium|latest|fast|max|xhigh|xl|1m)){0,2}$/,
  /^gemini-\d{1,2}(?:\.\d{1,2})?(?:-(?:flash|lite|neon|hydrogen|helium|argon|carbon|a|b|pro|preview|latest|exp|high|low|medium|thinking|tiered|trial|ultra|image|deep|fast|customtools|\d{2}|\d{3}|\d{4})){1,5}$/,
  /^deepseek-(?:chat|reasoner|coder|r\d|v\d)(?:[.-](?:\d{1,4}|base|pro|flash|exp|speciale|terminus|thinking|instruct|preview|turbo)){0,4}$/,
  /^(?:qwen|qwen-code|qwen-coder|qoder|kimi|glm|grok|minimax|muse-spark|mistral|llama|doubao|mimo)(?:[-.]?(?:[mkv]?\d{1,4}b?|coder|code|agent|reasoner|a\d+b|next|turbo|plus|instruct|latest|pro|chat|mini|large|fast|preview|max|air|flash|thinking|highspeed|high|contributor|vision|speed)){1,6}$/
]
const vendors=/^(?:openai|openai-codex|anthropic|google|google-vertex|google-ai-studio|deepseek|qwen|alibaba|dashscope|modelrouter|moonshotai|xai|z-ai|minimax|mistralai)\//
export function modelKey(raw) {
  if (typeof raw!=='string'||raw.length>100) return ''
  const id=raw.trim().toLowerCase().replace(vendors,'').replace(/-(?:20\d{2}-?\d{2}-?\d{2})$/,'')
  if (!id || id.length>56) return ''
  if (!families.some(rule=>rule.test(id))) return ''
  // A period or hyphen between the two Claude version numbers means the
  // same release. Group both provider spellings before choosing a winner.
  return id.replace(/^claude-(\d{1,2})(?:[-.](\d{1,2}))?-(opus|sonnet|haiku)(?=-|$)/,
    (_,major,minor,family)=>'claude-'+family+'-'+major+(minor?'-'+minor:''))
    .replace(/^(claude-(?:opus|haiku|sonnet)-\d{1,2})\.(\d{1,2})(?=-|$)/,'$1-$2')
}
export function modelName(id) {
  const key=modelKey(id)
  if (!key) return ''
  if (key.startsWith('o')&&/^o\d$/.test(key)) return key
  return key.replace(/^gpt-(\d+(?:\.\d+)?o?)/,'GPT~$1')
    .replace(/^(claude-)(opus|haiku|sonnet)-(\d+)-(\d+)/,'$1$2-$3.$4')
    .replace(/^(claude-)(\d+)-(\d+)-(opus|haiku|sonnet)/,'$1$2.$3-$4')
    .split('-').map(part=>({glm:'GLM',deepseek:'DeepSeek',minimax:'MiniMax',mimo:'MiMo'}[part]||
      (/^o\d$/.test(part)?part:part.charAt(0).toUpperCase()+part.slice(1)))).join(' ').replace('~','-')
}
export function rankModels(sources) {
  const grouped=new Map()
  for (const s of sources) for(const [id,n] of Object.entries(s.models||{})) {
    if(!n)continue
    grouped.set(id,(grouped.get(id)||0)+n)
  }
  return [...grouped].map(([id,total])=>({id,name:modelName(id),total})).sort((a,b)=>b.total-a.total||a.id.localeCompare(b.id))
}
export const percent=(part,base)=>part&&base?(part===base?'100%':part/base<.001?'<0.1%':part/base>.999?'>99.9%':Number((100*part/base).toFixed(1))+'%'):'0%'
