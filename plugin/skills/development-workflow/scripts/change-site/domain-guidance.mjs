import {briefQuestion} from './first-steps.mjs'
import {featuresOf,hasUI} from './product-data.mjs'

const prompts=[
 'Help me define the problem, primary users, measurable goals, and scope of the first version. Ask about any unresolved decisions before drafting the Product document.',
 'Map user journeys, screens, layers, states, and return paths based on the agreed requirements. Update Studio using this project’s data.',
 'Map the architecture, frontend, backend, permissions, API contracts, and data model. Record decisions and integration risks.',
 'Define milestones, task order, prerequisites, and plans for release and rollback.',
 'Create test scenarios from acceptance criteria. Show existing evidence and identify untested scenarios.',
 'Plan operations, monitoring, incident response, recovery, and service costs.'
]

// Project documents remain the source of truth. Never infer structured facts from prose.
function guide(m,name,narrative,ui){
 switch(name){
 case 'Product': {
  const mapped=featuresOf(m).length>0
  const described=narrative||m.description||m.scope
  const next=!mapped?(described?'Map the existing brief to a first feature. Keep the original prose and distinguish confirmed details from open questions.':'Ask about the problem, users, outcome and scope before drafting a short brief.'):
   !m.requirements?.length?'Propose a requirement linked to the first mapped feature.':
   !m.criteria?.length?'Propose testable acceptance criteria for mapped requirements.':'Review features, requirements and acceptance criteria for missing links.'
  return [briefQuestion,'A member needs proof that a book was checked out.',!mapped,next]
 }
 case 'Experience': return ui?
  ['How does a user complete the first action?','Choose a book, confirm the loan and see a receipt.',!m.screens?.length,'Trace screens, actions, states and return paths.']:
  ['What starts the operation and what result should the caller receive?','A loan request returns a receipt or an availability error.',!m.endpoints?.length,'Map triggers, inputs, outcomes and errors to operations. Do not invent screens.']
 case 'Engineering': return ['Which components handle the request and its failure cases?','The loan service checks availability before recording a loan.',![m.services,m.endpoints,m.entities,m.implementations,m.bindings].some(x=>x?.length),'Trace the contracts, permissions, dependencies and code locations that implement the behavior.']
 case 'Delivery': return ['What must happen first and who can verify completion?','Connect the loan service before testing the receipt.',!m.tasks?.length,'Identify tasks, dependencies, milestones and rollback conditions.']
 case 'Validation': return ['What would demonstrate the expected behavior?','One successful request produces exactly one loan ID.',!m.cases?.length,'Link acceptance criteria to test cases. Separate planned checks from observed results.']
 case 'Operations': return ['How will the team detect and recover from failures?','The service owner investigates a rise in failed loan requests.',!m.monitors?.length,'Identify the service, signals, alert owner and recovery steps.']
 }
}
export function domainGuidance(m,name){
 const key=name.toLowerCase()
 if(m.schemaVersion!==1){
  const index=m.review?.domains?.indexOf(name)
  return {prompt:index===1&&m.content?.hasUI===false&&!m.screens?.length?'Map actors, triggers, inputs, outputs, and error handling. Link each to its operations.':prompts[index]}
 }
 const docs=m.review?.docs?.filter(d=>d.key===key)||[]
 const source=docs[0]?.url
 const file=(source&&m.docs?.find(d=>d.url===source)?.path)||key+'.md'
 const hasNarrative=docs.some(d=>d.sections?.some(s=>s.blocks?.some(b=>b.type!=='heading'&&
  (b.text?.trim()||b.items?.length||b.rows?.length))))
 const ui=hasUI({content:m.content,screens:m.screens||[]})
 const [question,example,missing,task]=guide(m,name,hasNarrative,ui)
 const readOnly=m.sharing?.mode!=='interactive'
 const mode=readOnly?'Review only. Do not modify files.':'Propose changes before editing any source.'
 const prompt=[mode,'Use genora:studio-content.',source?'Read '+file+'.':'Locate the '+name+' source first.',
  name!=='Product'&&(missing?'Identify the first missing mapping.':'Review the existing mappings.'),task,
  'Preserve IDs and the source language. Mark unknowns.'].filter(Boolean).join(' ')
 return {question,example,missing,source,file,hasNarrative,ui,readOnly,prompt}
}
