import React from 'react'
export function Time({at}){
 return at&&Number.isFinite(Date.parse(at))?<time dateTime={at} title={at}>{new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short'}).format(new Date(at))}</time>:at||null
}
