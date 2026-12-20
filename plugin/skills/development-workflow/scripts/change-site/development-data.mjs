import {workspaceData,workspaceMatches} from './workspace-data.mjs'
import {developmentContext} from './development-data-context.mjs'
import {developmentOverview} from './development-data-overview.mjs'
import {allDevelopments} from './development-data-all-developments.mjs'
import {newDevelopment} from './development-data-new-development.mjs'
import {developmentPath} from './development-data-path.mjs'
import {roadmapData} from './development-data-roadmap.mjs'
import {selectBoardList} from './development-data-board-list.mjs'
import {taskDetailData} from './development-data-task-detail.mjs'
import {discoveryData} from './development-data-discovery.mjs'
import {requirementsData} from './development-data-requirements.mjs'
import {impactAnalysisData} from './development-data-impact-analysis.mjs'
import {impactRiskData} from './development-data-impact-risk.mjs'
import {developmentDesign} from './development-data-design.mjs'
import {designDecisionData} from './development-data-design-decision.mjs'
import {planningData} from './development-data-planning.mjs'
import {implementationData} from './development-data-implementation.mjs'
import {implementationLedger} from './development-data-implementation-evidence.mjs'
import {finalValidationData} from './development-data-final-validation.mjs'
import {completionHandoffData} from './development-data-completion-handoff.mjs'
import {changeHistoryData} from './development-data-change-history.mjs'
export {selectChangeHistory} from './development-data-change-history-selection.mjs'
export {selectCompletionHandoff} from './development-data-completion-handoff-selection.mjs'
export {selectFinalValidation} from './development-data-final-validation-selection.mjs'
import {implementationDemoModel} from './development-data-implementation-demo.mjs'
export {selectImplementation,developmentDemo,implementationDemoModel} from './development-data-implementation-demo.mjs'
export {selectPlanning} from './development-data-planning-structure.mjs'
export {selectDesignDecision} from './development-data-design-decision-state.mjs'
export {selectDesign} from './development-data-design-selection.mjs'
export {selectImpactRisk} from './development-data-impact-risk.mjs'
export {selectImpactAnalysis} from './development-data-impact-selection.mjs'
export {selectRequirements} from './development-data-requirements-trace.mjs'
export {selectDiscovery} from './development-data-discovery-review.mjs'
export {operationDiscovery} from './development-data-discovery-sources.mjs'
export {selectBoardList}
export {selectRoadmap} from './development-data-roadmap.mjs'
import {evidenceData} from './development-data-signals.mjs'
export {selectDevelopmentPath} from './development-data-path.mjs'
export {selectNewDevelopment} from './development-data-new-development.mjs'
export {selectDevelopments} from './development-data-all-developments.mjs'

// Browser API: developmentData(model, {workspace, change, task, attempt, offline, mode})
// For a separate, synthetic session only: developmentData(developmentDemo(), {mode:'demo'}).
// Returns {project, snapshot, overview, allDevelopments, newDevelopment, developmentPath, roadmap, boardList, taskDetail, discovery, requirements, impactAnalysis, impactRisk, design, designDecision, planning, implementation, finalValidation, completionHandoff, changeHistory}.
// D12: selectChangeHistory(page,{category,query,order,focus,action,text,baseRevision}) is session-local.
// D11: selectCompletionHandoff(page,{action,purpose,recipientKind,baseRevision}) never sends or writes.
// D10: selectFinalValidation(page,{action,criterion,target,baseRevision}) keeps the D09 simulation in memory.
// D09: selectImplementation(page,{action,taskId,attemptId,baseRevision}) returns an in-memory selection.
// Project implementationDemoModel(baseDemo,selection) across all views and rebuild its workspace projection.
// D08: selectPlanning(page,{action:'preview'|'cancel',phaseId,baseRevision}) retains the scoped roadmap.
// plan.activeRevision remains the recorded baseline. A structural assessment grants no execution rights.
// D07-A: selectDesignDecision(page,{action,optionId,mode,reason,baseRevision}) is local to
// the selected screen and variant. A candidate never replaces visual or prototype approval.
// D07: selectDesign(page,{screenId,viewId,platformId,device,state,theme,orientation,excludeLibrary}).
// The source inventory stays intact. Demo archive frames never imply design or prototype approval.
// D06-A: selectImpactRisk(page,{riskId,target,baseRevision}) preserves the parent selection.
// risks are estimates; findings, mitigation and retest records are separate. No test execution.
// D06: selectImpactAnalysis(page,{filter,focus,viewMode,simulate,reset,baseRevision}). Map and List
// share selection.visible, visibleIds and edgeIds. Confirmed links indicate recorded mapping only.
// D05: requirements.criteria[].checks are scoped to a case and target. coverage.count is the
// known number of unmapped criteria, not the number of failed tests. criterion and target
// select a local focus. selectRequirements(page,{action:'preview'|'cancel',baseRevision}) is read-only.
// D04: select a change, a D02-A requestId, or validated Operations originKind/originId.
// operationDiscovery(model,{workspace,kind,id}) returns route options or null.
// selectDiscovery(page,{action,questionId,answer,baseRevision}) previews a demo response only.
// A request summary is not a quotation. A preview does not change decisions, scope or permission.
// D03-B: pass task, optional change and attempt. taskDetail.task points to the Roadmap task.
// detail {goal,owner,blockReason,prerequisites,consumers,available,stepId,stepPosition,stepTotal,reopenedByAttemptId}.
// steps, links, reproduction, attempts[].proofs, unassignedProofs and availability are read-only.
// selectedAttemptId is independent from latestAttemptId. completion.allowedInDemo only enables preview.
// Use canReadEvidence:false to withhold evidence from the task panel. Source authorization belongs to the loader.
// D03-A: selectBoardList(s.road,{viewMode:'board'|'list',task?,attempt?}) after shared filters.
// columns[].{state,ids,count} uses the column title. cards[] / rows[] fields task (ID), state
// (column), label (badge), changeIds, milestone, milestoneId, destination. Rows keep the full
// milestoneProgress; cards have targetLabels, blockers and reopened. detail is a safe Intent or null.
// D03: selectRoadmap(data.roadmap,{query,status,milestone,ungrouped,sort}).
// status: all/open/done/blocked/reopened/ready/review/cancelled/planned/in progress or a custom column; milestone: group.id;
// ungrouped: true includes tasks with no milestone, including the separate archive in project scope.
// sort: order/name/most-open. Use milestone:'UNG' or 'ARC' to isolate one group.
// scope {kind,changeId,label,taskIds}, summary {progress,remaining,recordCount,matched}, selection.visibleIds.
// groups[] {id,name,kind,stage,changeId,changeIds,taskIds,visibleIds,progress,orderConflict,targetId,dueAt,destination}.
// tasks[] {id,title,status,column,label,target,targets,changeId,changeIds,milestoneId,attemptId,attempts,depends,consumers,
// blockedReason,available,destination}. status is canonical; column groups labels such as Reopened under In progress.
// edges[] {from,to,kind,external,issue,blocking}. plan {changeId,source,reason,activeTask,attempt,destination,implementation}.
// Demo M01 Scope & access, M02 Progress sync, M03 Playback validation, M04 Subject selection,
// UNG T10, ARC X01. T04 → T05 → T06 → T07 reopened, then T08 and T15 blocked.
// D02-B: selectDevelopmentPath(data.developmentPath,{stage}) selects an inspector only.
// work is a D02 row or null for a draft. draft, title, kind, status, reason, requestExcerpt,
// followUp, currentStage and viewedStage (keys), stages[] {key,label,state,order,reason,applies,action,source},
// inspector {key,goal,inputs,outputs,owner,decisions,blockers,prerequisites}, scope {included,excluded,targets,goal,origin,decisionIds},
// review {taskId,taskTitle,attemptId,attempts,proof,revisit,summary,reason,task,evidence}, related {items,dependencies,next,history,roadmap}.
// Supply change for actual work or requestId for a proposal (or a confirmed follow-up).
// Pass requestId, corrected, answer, withdrawn, baseRevision in memory, never in URLs.
// The default demo scope starts with 'Lesson player'. For 'follow-up' actions.continue
// points to CHG-001/T07/02. Each Operations request has a distinct decision.question.
// D02-A: selectNewDevelopment(pageData,{requestId,corrected,withdrawn,answer,baseRevision})
// Explicit input: model.content.development.requests[] = {id?,projectId?,intent,label,summary,
// origin?:{area,ref,related,target},draft?,matches?:[{workId,confirmed,reason}],question?,options?}.
// Only shareable summaries should be supplied. No conversation lookup or project write.
// requests[]: {id,label,detail,kind,origin,area}. Keep transient options per request id.
// Demo IDs: new, follow-up, saved, discussion, mobile, privacy, access, audit, ambiguous.
// More requests: pageData.classifications[] = {id,requestId,title,kind,summary,reason}
// (12 demo examples). Use requestId with selectNewDevelopment, no extra UI catalog.
// request: {id,summary,intent,source,receivedAt,label,detail}; origin: {area,ref,related,target,returnTo}.
// matches[]: {workId,title,reason,refs,confirmed,destination}; draft: {draftId,baseRevision,changeId,
// title,kind,goal,scope,excluded,assumptions,targets,reasons,proposedStages,proposedTasks}.
// decision: {state,question,options,answer,affected,canUndo,canCorrect,canCancel,reason}.
// state: new | follow-up | clarification | discussion | audit | investigation | ambiguous | withdrawn | conflict | empty.
// preview: {prior,added,removed,recheck,destination}; actions: {path,discovery,continue,back}.
// answer: 'private', 'shared' or 'later'. Local confirmation only; Keep draft does not set withdrawn.
// D02: const register = selectDevelopments(data.allDevelopments, {bucket,query,sort})
// sort: 'id' (default), 'title' (A–Z), 'priority', 'progress'. URL status sets the initial bucket.
// register.items[] (Work), counts, filters, visible:{ids,matched,total,pageCount}, issues.
// register.availability.items = ready | empty | pending | unavailable | partial (unfiltered source)
// register.availability.visible = empty if query has no results and the full source is known.
// register.meta[] keyed by changeId: goal,reason,priority,scale,version,origin,dependsOn[],
// next (Intent|null), nextLabel, followUp (boolean), stageLabel, history (Intent), historyCount (number|null),
// eventIds[], serviceNames[] and roadmap (Intent). Services are not release platforms.
// A continuation uses a linked event with followUp:true, or g.followUp:true.
// register.examples[] is separate in demo mode only, each {work,meta}. Never counted.
// overview: state, availability, summary, focus, focusState, taskPeek, queue,
// upcoming, dependencies, activity, projectHealth, release, projectProgress, issues.
// overview.active[] (includes blocked) and overview.planned[] are Work rows:
// {id,title,kind,status,bucket,stage,targets,taskIds,progress,progressBasis,at,destination}.
// overview.actions = {continue,roadmap,plan,detail,request,all,quality,releases}.
// queue rows have id,ref,title,reason,impact,priority,target,changeId,destination.
// focus: changeId, title, status, stage, goal, targets, taskId, stepId, attemptId,
// progress, request, lastProof. taskPeek: task (id/title/status), attempt, step,
// stepPosition, stepTotal, requirements, decisionOwner, requestExcerpt,
// attempts[] ({id,status,revision,current}). Continue never uses a historical attempt.
// focusState.actions and queue[].destination use {area,page,params,enabled,reason}.
// Pagination is opt-in (filters.pageSize, filters.page). The caller owns navigation and local UI state.
export function developmentData(model, options={}){
 const input=options.mode==='demo'&&options.implementationSelection?
  implementationDemoModel(model,options.implementationSelection):(model??{})
 const shared=input===model?options.workspace:null
 const workspace=workspaceMatches(shared,input)?shared:workspaceData(input)
 const context=developmentContext(input,workspace,options)
 const register=allDevelopments(context)
 const request=newDevelopment(context,register)
 const evidence=evidenceData(context)
 const path=developmentPath(context,register,request,evidence.proofs)
 const overview=developmentOverview(context,evidence)
 const roadmap=roadmapData(context,register,overview)
 const discovery=discoveryData(context,request,path,evidence.proofs)
 const requirements=requirementsData(context,discovery,roadmap,evidence.proofs)
 const impactAnalysis=impactAnalysisData(context,requirements,roadmap)
 const design=developmentDesign(context,path,requirements,impactAnalysis)
 const taskDetail=taskDetailData(context,roadmap,evidence.proofs)
 const planning=planningData(context,discovery,requirements,roadmap,impactAnalysis)
 const ledgerIssues=[]
 const records=requirements.work&&roadmap.scope.changeId===requirements.work.id&&roadmap.scope.valid&&roadmap.tasks.length?
  implementationLedger(context,requirements.work,roadmap.tasks,evidence.proofs,ledgerIssues):null
 const execution={...records,issues:ledgerIssues}
 const implementation=implementationData(context,roadmap,requirements,planning,taskDetail,evidence.proofs,execution,
  selection=>developmentData(implementationDemoModel(input,selection),{...options,workspace:null,
   implementationSelection:null,task:selection.taskId,attempt:selection.selectedAttemptId}).implementation)
 const finalValidation=finalValidationData(context,roadmap,requirements,implementation,
  (selection,run)=>developmentData(run?implementationDemoModel(input,run):input,{...options,workspace:null,
   finalValidationSelection:selection,implementationSelection:null,task:undefined,attempt:undefined}).finalValidation)
 const completionHandoff=completionHandoffData(context,register,discovery,implementation,finalValidation,
  ()=>developmentData(input,{...options,workspace:null,completionHandoffSelection:null,implementationSelection:null}).completionHandoff)
 const changeHistory=changeHistoryData(context,register,roadmap,requirements,finalValidation,implementation,execution)
 return {project:context.project,snapshot:context.snapshot,overview,
  allDevelopments:register,newDevelopment:request,developmentPath:path,roadmap,boardList:selectBoardList(roadmap,options),
  taskDetail,discovery,requirements,
  impactAnalysis,impactRisk:impactRiskData(context,impactAnalysis,roadmap,evidence.proofs),
  design,designDecision:designDecisionData(context,design,roadmap,evidence.proofs),
  planning,implementation,finalValidation,completionHandoff,changeHistory}
}
