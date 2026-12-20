import {ref} from './development-data-context.mjs'

// A proposal in this fixture is never a user approval, registry entry or run.
const edits=new Map([
 ['LP-D-DEFAULT',['E01','Save a checkpoint','Preserve the pause point before the learner changes devices.',
  'Latihan','Simpan posisi','Pause on laptop → save the current second → resume on phone.',['TC-1','TC-2']]],
 ['LP-M-DEFAULT',['E02','Show saved progress','Avoid starting over when a valid checkpoint is available.',
  'Latihan','Lanjutkan','Open the lesson → read the last save → resume at that point.',['TC-2']]],
 ['LP-M-LOADING',['E03','Explain the wait','Avoid playback from zero while the previous save is loading.',
  'Memuat…','Memuat progres…','Open the player → wait for the saved position → resume.',['TC-2']]],
 ['LP-M-ERROR',['E04','Retry a failed sync','A learner should be able to retry without losing the saved second.',
  'Gagal memuat','Coba lagi','Sync fails → keep the last save → retry without leaving the lesson.',['TC-2','TC-4']]],
 ['LP-M-DENIED',['E05','Clarify access','Keep another learner’s position private after switching accounts.',
  'Akses terbatas','Ganti akun','Access denied → choose an account → verify access again.',['TC-3']]],
 ['LP-M-EMPTY',['E06','Start without a save','Make the first visit clear without inventing a saved position.',
  'Belum ada data','Mulai pelajaran','No saved point → start the lesson → save the first checkpoint.',['TC-1']]],
 ['CL-D-DEFAULT',['E07','Clarify entry','Prevent a filter change from sending the learner to a different lesson.',
  'Lanjutkan belajarmu','Buka pelajaran','Choose a course → open the intended lesson → check progress.',['TC-5']]]
])
const directions={
 'LP-D-DEFAULT':[
  ['A','Stacked','53:7436','Read the prompt, then check the choices below.','53:11677','53:10477'],
  ['B','Split view','53:7438','Read the prompt on the left and scan choices on the right.','163:58115','53:23977'],
  ['C','Centered','53:7439','Read the centered prompt, then compare the two cards.','163:58116','53:24277']],
 'CL-D-DEFAULT':[
  ['A','Stacked','53:7418','Start at the top, then pick a course below.','53:11377','53:10177'],
  ['B','Split view','53:7420','Keep Start on the left and choose a course on the right.','163:58106','53:23377'],
  ['C','Centered','53:7421','Start in the center, then scan the two course cards.','163:58107','53:23677']]
}

export function decisionExample(design){
 const {variant,reference,references}=design.selection
 const {screenId,viewId}=variant
 const [id,title,reason,heading,cta,flow,caseIds]=edits.get(viewId)
 const prefix=viewId.split('-')[0],explorationId='demo-visual'
 const proposal={id,title,reason,summary:title+'. '+reason,heading,cta,flow,caseIds,proposedRevision:prefix+'-'+id}
 const options=(directions[viewId]||[]).map(([key,label,sourceId,note,compareId,explorationSourceId])=>({
  id:key,label,note,sourceId,compareId:compareId??null,screenId,viewId,explorationId,asset:null,preview:null,
  beforeId:prefix==='LP'?'53:7437':'53:7419',
  explorationSourceId,
  matches:true,proposedRevision:prefix+'-'+key+'1'}))
 const scope=[ref('screen',screenId),ref('view',viewId)]
 const capture=references.find(r=>r.kind==='capture')
 // LEFT-04 documents a separate Before frame for the library. It has no
 // build metadata and must not become an implementation capture in D07.
 const archiveCapture=viewId==='CL-D-DEFAULT'?{kind:'archive-capture',label:'Archive capture',
  screenId,viewId,key:variant.key,sourceId:options[0].beforeId,validity:'provisional',
  approval:null,asset:null,preview:null}:null
 const evidence=capture||archiveCapture?{title:'Desktop evidence provisional',
  summary:'Compare uses Desktop Default. A capture exists, but approval and revision details are pending.'}:
  {title:'Mobile evidence missing',
   summary:'Only Archive A matches this state. Review this edit directly. Desktop layouts do not cover Mobile.'}
 const comparison={before:ref('archive',reference.sourceId),planned:ref('proposal',id),
  prototype:null,actual:capture?ref('capture',capture.sourceId):null,comparable:false,differences:[flow],reason:evidence.summary}
 return {options,scope,proposal,evidence,comparison,explorationId,archiveCapture,mode:'small-edit',prototype:null,
  prototypeSourceId:viewId==='LP-D-DEFAULT'?'53:14977':viewId==='CL-D-DEFAULT'?'53:14677':null,
  visual:{optionId:null,at:null,reason:null,scope:[],state:'Awaiting selection'}}
}
