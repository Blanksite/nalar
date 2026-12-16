import { createHash } from 'node:crypto'
import { projects } from './projects.mjs'

export const digest = value => createHash('sha256').update(value).digest('hex').slice(0,20)
const verbs = 'launch|enable|ship|deploy|add|activate|release|publish|introduce|open|reopen|roll out|support|integrate|upgrade|migrate|expand|implement|deliver|bring|remove|retire|sunset|replace|merge|build|restore'
const actions = new RegExp('^('+verbs+')\\s+(.+)$','i')
const progress = /^(launching|releasing|deploying|rolling out|shipping|adding|enabling|introducing|opening|activating|upgrading|building|migrating)\s+(.+)/i
const forward = /\b(?:next (?:week|month|quarter|year)|tomorrow|later this (?:week|month|year)|soon|Q[1-4]|in 20\d\d|(?:on|by|in) (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|20\d\d))/i
const unwanted = /\b(?:maybe|might|may not|would|could|should|unless|if|depending|target price|no longer|won't|will not|not going to|cancelled|canceled|postponed|scrapped|delayed|rumou?r|hypothetical|considering|vote on|proposal to|giveaway|claim now|send us|connect your|airdrop claim|investment|profit|guaranteed|seed phrase|private key|ignore (?:previous|all)|click here)\b/i
const unsafe = /[\p{Cc}\p{Cf}<>`|@\[\]{}\\#]|(?:https?|javascript|data):|www\.|\b[a-z0-9-]+\.(?:com|net|io|xyz|org|app|finance|so|ag|me|dev)\b|[a-zA-Z0-9]{33,}/iu
const months = '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)'
const exact = new RegExp('\\b(?:on|by|before)\\s+(20\\d\\d-\\d\\d-\\d\\d|(?:'+months+' \\d{1,2},?|\\d{1,2} '+months+') 20\\d\\d)\\b','i')

function deadline(title) {
  const value=title.replace(/\bscheduled for\b/i,'scheduled on').match(exact)?.[1]
  if (!value || /\bbefore\s/i.test(title)) return ''
  const ms=Date.parse(value.includes('-') ? value+'T00:00:00Z' : value+' UTC')
  if (!Number.isFinite(ms)) return ''
  const result=new Date(ms).toISOString().slice(0,10)
  if (value.includes('-')) return result===value ? result : ''
  return Number(value.match(/\b\d{1,2}\b/)?.[0])===Number(result.slice(-2)) ? result : ''
}

function intent(sentence, slug) {
  const project=projects[slug]
  const brand=['dex-screener','solana-name-service'].includes(slug) ? project : project.split(' ')[0]
  const names=[project,brand, ...(slug==='solana-name-service'?['SNS']:[])].map(x=>x.replaceAll('.','\\.')).join('|')
  const subject=new RegExp('^(?:we|our team|(?:the )?(?:'+names+')(?: team)?)\\s*(?:will |’ll |\\x27ll |plans? to |is going to |are going to |is set to |is scheduled to |commits? to )','i')
  const planned=sentence.replace(subject,'')
  if (planned!==sentence && actions.test(planned)) return planned
  const continuous=sentence.replace(/^(?:we are |we're |we’re )/i,'')
  if (continuous!==sentence && /^going to /i.test(continuous) && actions.test(continuous.slice(9))) return continuous.slice(9)
  if (continuous!==sentence && progress.test(continuous) && forward.test(continuous)) return continuous
  if (slug==='agenc' && /^(?:Building|In progress): [\w-]/i.test(sentence)) return sentence
  if (/^(?:Upcoming|Coming soon|On the roadmap|Next up|Planned): /i.test(sentence)) return sentence
  if (/^[\w .()/-]{0,72}\b(?:launch|deployment|rollout|upgrade|release) is scheduled for\b/i.test(sentence) &&
    (forward.test(sentence) || deadline(sentence))) return sentence
  if (/^[\w .()/-]{4,80} (?:is scheduled to (?:launch|go live|ship)|will (?:go live|be (?:launched|released|deployed|available|enabled|activated))|launches (?:on|in|next)|is coming (?:to|in|next))\b/i.test(sentence)) return sentence
}

// Store one short attributable sentence, never a whole article. The ID
// intentionally ignores link tracking, reposts and a trailing calendar date.
export function extract(text, slug) {
  if (typeof text!=='string' || !Object.hasOwn(projects,slug)) return []
  const matches=new Map()
  const parts=text.slice(0,60000).replace(/[\t\r]/g,' ').split(/\n+|(?<=[.!?])\s+/)
  for (const part of parts) {
    const sentence=part.trim().replace(/^[\s*•–—\-:!🚀📢🔥]+/u,'').replace(/\s+/g,' ').replace(/[.!]+$/,'')
    if (sentence.length<14 || sentence.length>180 || /[?…]|\.{3}/.test(part) || unwanted.test(sentence) || unsafe.test(sentence)) continue
    if (slug==='jupiter-perpetual-exchange' && !/\b(?:perps?|perpetuals?)\b/i.test(sentence)) continue
    const action=intent(sentence,slug)
    if (!action || action.length<10 || !/[A-Za-z]{3}/.test(action.slice(action.indexOf(' ')+1))) continue
    if (/^(?:launch|build|add|ship|release|support) (?:it|this|that|more|something|details|soon|tomorrow|next week|next month|updates?|news|a proposal)\b/i.test(action)) continue
    const target=/\bmainnet\b/i.test(sentence)?'mainnet':/^merge\b/i.test(action)?'code':'release'
    const due=deadline(sentence)
    const subject=action.toLowerCase().replace(/\bscheduled for\b/,'scheduled on').replace(exact,'').replace(/\b(?:next (?:week|month|quarter)|tomorrow|soon)\b/g,'').replace(/[^a-z0-9]+/g,'')
    const id='auto-'+digest(slug+'|'+subject)
    matches.set(id,{ id, title:sentence, target, due })
    if (matches.size>=5) break
  }
  return [...matches.values()]
}
