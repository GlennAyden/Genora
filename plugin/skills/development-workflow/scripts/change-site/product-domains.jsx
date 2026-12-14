import React from 'react'
import {hasUI,profileLabels} from './product-data.mjs'

export function profileText(m){
 return (m.content?.capabilities||[]).map(c=>profileLabels[c]||c).join(' · ')
}
export function domainText(m,i,topics){
 if(i===1&&!hasUI(m))return 'Inputs, outputs and interactions without a visual interface'
 return topics[i][0]
}
export function DomainSummary({m,mode}){
 switch(mode){
  case 'Experience':
   return <p>This profile has no screens. Review service contracts and operations in <a href="?view=Integration">Integrations</a>.</p>
  default:return null
 }
}
