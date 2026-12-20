import {workspaceContext} from './workspace-data-context.mjs'
import {ids,page,pending,reference,safeText,uniqueIndex,validDate} from './workspace-data-shared.mjs'
import {overviewData} from './workspace-data-overview.mjs'
import {productData} from './workspace-data-product.mjs'
import {featuresData} from './workspace-data-features.mjs'
import {designData} from './workspace-data-design.mjs'
import {architectureData} from './workspace-data-architecture.mjs'
import {qualityData} from './workspace-data-quality.mjs'
import {releaseChecks,releasesData} from './workspace-data-releases.mjs'
import {operationsData} from './workspace-data-operations.mjs'
import {knowledgeData} from './workspace-data-knowledge.mjs'
import {settingsData} from './workspace-data-settings.mjs'

function projectData(m,context){
 return {id:safeText(m.id),title:safeText(m.title)||safeText(m.review?.title),description:safeText(m.description),
  stage:safeText(m.stage),language:safeText(m.contentLanguage),updatedAt:validDate(m.updatedAt),
  revision:safeText(m.content.revision)||safeText(m.content.registry?.revision),
  version:safeText(m.projectVersion)||(!m.schemaVersion?safeText(m.version):null),
  capabilities:ids(m.capabilities??m.content.capabilities).filter(safeText),
  targets:[...context.targets.values()].map(t=>({
   id:t.id,name:safeText(reference(t).name)||t.id,platform:safeText(t.platform),technology:safeText(t.technology)
  }))}
}

// Evaluate distribution once, before Overview derives the shared readiness gates.
// A local calculation must not make a deferred technical payload look loaded.
function prepareReadiness(m,context){
 const waiting=pending(m,'technical')
 context.releaseChecks=releaseChecks(m,context).map(row=>waiting&&row.verified?
  {...row,verified:false,level:'review',reason:'Distribution check not loaded'}:row)
 if(context.releaseChecks.length)context.technical.set(33,context.releaseChecks)
 if(!context.technical.size)return m
 const technical=Array.from(context.technical,([point,items])=>({point,items}))
 return {...m,content:{...m.content,technical}}
}

// Acceptance counts distinct source criteria. A testing matrix row may group
// several criteria or represent another kind of gap. Never parse its label.
function acceptanceCoverage(input,criteria){
 const unknown=state=>({state,unmappedCriteria:null,unmappedCriteriaIds:[]})
 if(!Array.isArray(input.criteria))return unknown(pending(input,'criteria')?'pending':'unavailable')
 if(!input.criteria.length)return {state:'empty',unmappedCriteria:0,unmappedCriteriaIds:[]}
 if(!Array.isArray(input.cases))return unknown(pending(input,'cases')||pending(input,'testing')?'pending':'unavailable')
 if(criteria.length!==input.criteria.length||uniqueIndex(criteria).size!==criteria.length||
    uniqueIndex(input.cases).size!==input.cases.length||input.cases.some(c=>!safeText(c.id)||
      c.criterionIds!=null&&(!Array.isArray(c.criterionIds)||!c.criterionIds.every(safeText))))return unknown('partial')
 const unmappedCriteriaIds=criteria.filter(c=>!c.caseIds.length).map(c=>c.id)
 return {state:'ready',unmappedCriteria:unmappedCriteriaIds.length,unmappedCriteriaIds}
}

// Equal project IDs and document revisions do not identify a demo state or a
// test ledger. Keep provenance outside the serializable browser model.
const sources=new WeakMap()
export const workspaceEventIndex=data=>sources.get(data)?.eventIndex
export function workspaceMatches(data,model){
 const revision=model?.content?.revision??model?.content?.registry?.revision
 if(!model?.id||!revision||data?.project?.id!==model.id||data.project.revision!==revision)return false
 const source=sources.get(data)
 return !!source&&source.model===model&&source.content===model.content&&
  source.tasks===model.tasks&&source.runs===model.runs&&source.evidence===model.evidence&&
  source.testingRevision===(model.testing?.revision??model.content?.testing?.revision)
}

// Reproject the current snapshot on demand. Lazy Studio details can arrive on
// the same model instance and must not be suppressed by an identity cache.
export function workspaceData(model,options={}){
 const {m,context}=workspaceContext(model,options)
 const project=projectData(m,context)
 const assessed=prepareReadiness(m,context)
 const brief=productData(m,context)
 const {state:acceptance,unmappedCriteria,unmappedCriteriaIds}=acceptanceCoverage(context.input,brief.criteria)
 const product={...brief,...page({...brief.availability,acceptance},{unmappedCriteria,unmappedCriteriaIds})}
 const features=featuresData(m,context,product)
 const design=designData(m,context)
 const overview=overviewData(assessed,context,features,design)
 product.attention=overview.attention.filter(row=>row.domain==='Product')
 const architecture=architectureData(m,project,context)
 const validation=qualityData(m,context,overview,design,features)
 const quality={...validation,...page({...validation.availability,acceptance},{
  summary:{...validation.summary,unmappedCriteria},coverage:{...validation.coverage,unmappedCriteriaIds}})}
 const releases=releasesData(m,context,overview,product,project)
 const operations=operationsData(m,context,releases)
 const knowledge=knowledgeData(m,context,product,architecture,quality)
 const settings=settingsData(m,context,project,knowledge,quality)
 const data={project,overview,product,features,design,architecture,quality,releases,operations,knowledge,settings}
 sources.set(data,{model,content:model?.content,tasks:model?.tasks,runs:model?.runs,evidence:model?.evidence,eventIndex:context.eventIndex,
  testingRevision:model?.testing?.revision??model?.content?.testing?.revision})
 return data
}
