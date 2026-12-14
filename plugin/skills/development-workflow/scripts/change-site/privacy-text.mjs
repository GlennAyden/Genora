// Local preflight only. Findings must never contain the matched text or its hash.
const email=/[\w.!#$%&'*+/=?^_{|}~-]{1,64}@[a-z0-9-]{1,63}(?:\.[a-z0-9-]{1,63})+\b/i
const credential=/(?:^|[^\w-])(?:api[-_ ]?key|(?:access|refresh|auth)[-_ ]?token|token|(?:client[-_ ]?)?secret|password|passwd|kata sandi)["']?\s*[:=]\s*["']?(?!\$\{|<|[*•]|(?:null|false|true|undefined)\b)[^\s"',;<>]{4,}/i
const keyMaterial=/-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----|\bbearer\s+[\w.~+/-]{8,}|\b(?:gh[pousr]_|github_pat_|sk-(?:live-|proj-)?)[A-Za-z0-9_-]{16,}/i
const identity=/(?:^|[^\w-])\d{4}(?:[ -]?\d{4}){3}(?![\w-])|\b(?:nik|ktp|national id|passport|paspor|ssn)\b["']?\s*[:=#]?\s*[a-z]?\d{6,18}\b/i
function hasPhone(line){
 // Require an international prefix, Indonesian mobile prefix, or explicit phone label.
 const numbers=/(?:^|[^\w-])((?:\+\d|08|628)(?:[ ().-]{0,3}\d){7,14})(?![\w-])/g
 for(const match of line.matchAll(numbers)){
  const number=match[1].replace(/\D/g,'')
  if(number.length>=10&&number.length<=15)return true
 }
 return /\b(?:phone|tel|telepon|hp|mobile|whatsapp|ponsel)\b["']?\s*[:=]?\s*\(?\d(?:[ ().-]{0,3}\d){8,14}\b/i.test(line)
}

export function privacyIssues(text){
 const issues=[]
 const lines=String(text??'').split(/\r\n?|\n/)
 for(let i=0;i<lines.length;i++){
  const line=lines[i]
  const flag=category=>issues.push({category,line:i+1,blocking:true})
  if(keyMaterial.test(line)||credential.test(line))flag('Possible credential')
  if(line.includes('@')&&email.test(line))flag('Email address')
  if(identity.test(line))flag('Possible identity number')
  else if(hasPhone(line))flag('Possible phone number')
 }
 return issues
}
