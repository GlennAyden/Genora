// Keep help available before any packages, runtime or user project are loaded.
const commands={
 'project matrix':['Read','<root>','Compare platform-specific checks, runtime results and release evidence by target.'],
 'project handoff':['Read','<root> --id ID [--goal feature|fix|review] [--budget 1200] [--since revision]','Read a bounded, untrusted context packet for a fresh session.'],
 'project rescan':['Write','<root> [--product all] [--forget]','Incremental scan with a private local cache. --forget clears only this project and product selection. No writes to the project.'],
 'project trace':['Read','<root> --id ID','Trace recorded consumers, operations, schema links, events, tests and evidence in both directions.'],
 'project detect':['Read','<root>','Identify new, existing, legacy or ambiguous sources without writing.'],
 'project route':['Read','<root> --task "<request>"','Choose a workflow by intent and project state.'],
 'project start':['Write','<root> [--name name] [--capabilities web,api] [--product all]','Initialize an empty project with instructions. Existing projects get a read-only import preview.'],
 'project guide':['Write','<root>','Install managed project instructions without replacing user rules.'],
 'project check':['Read','<root> [--task text] [--feature ID] [--file path] [--doc .room/product.md] [--workflow | --plan | --phase name] [--change ID] [--scale small|substantial]','Check changed files and feature documentation before updating the index. Exit 1 for review or blockers.'],
 preview:['Preview','<source> [--read-only | --sync] [--port 0] [--model <json>] [--change <folder>] [--reference <file>]','Use --read-only for review. Local editing allows approved selections. --sync writes indexes. Stop with Ctrl+C.'],
 init:['Write','<project>/.room [name] [--capabilities web,api]','Create project documents in a new .room and install managed AGENTS.md instructions. See profiles for project types.'],
 example:['Write','<new-project-folder> [--profile web|api]','Use an absolute path outside the Genora repository, plugin and runtime cache.'],
 profiles:['Read','[mobile|web|cli|job|api]','Choose product capabilities and platform targets.'],
 guide:['Read','list | <topic> [section]','Find implementation guidance.'],
 standard:['Read','list | <number> [--platform]','Read the project standards.'],
 version:['Read','X.Y.Z open|next none|fix|feature|breaking [impact...]','Recommend a version without changing it.'],
 doctor:['Read','[--strict]','Check the local runtime and offline readiness. Use --strict to fail when not ready.'],
 supply:['Read','[advisory-file]','Inspect dependencies from the lockfile.'],
 prepare:['Write','[--offline]','Prepare the local runtime. Offline setup needs a ready runtime or populated npm cache.'],
 repair:['Write','[--offline]','Build and verify a new runtime before switching.'],
 'offline pack':['Write','<new-file.kit>','Pack verified dependencies for this target.'],
 'offline inspect':['Read','<file.kit>','Verify contents and compare the digest with a trusted source.'],
 'offline install':['Write','<file.kit> --sha256 <trusted-digest>','Install matching dependencies without npm.'],
 'lifecycle plan':['Preview','<marketplace> [--artifact <extracted-plugin>] [--confirm <digest>]','Confirmation saves a recovery checkpoint. Codex handles activation.'],
 'lifecycle restore':['Preview','<checkpoint> [--confirm <checkpoint>]','Confirmation recovers the runtime if needed. Activate through Codex separately.'],
 storage:['Preview','<source> [--uninstall-preview | --task <ID> (--relink-from <old-folder> | --older-than-days <days>) [--confirm <digest>]]','Only confirm after reviewing the history copy or cache compaction.'],
 'content audit':['Read','<source> [--compact [--section <field>]] [--discover-tests] [--change <folder>] [--reference <file>]','Inspect project health and mappings.'],
 'content import':['Read / Write','<source> [--code <repository> [--product <root|all>] [--scope-manifest <file>] [--decisions <file>] [--deep <operation-id>] [--compare <scan.json>]] [--stage <new .room> --confirm <token>]','Preview candidates. Only confirmed staging creates an isolated copy.'],
 'content accept':['Read','<source> [--code <repository> [--product <root|all>] [--scope-manifest <file>] [--decisions <file>] [--deep <operation-id>] [--compare <scan.json>]]','Check recorded import completeness. Add --code to require discovery and evidence checks. Review or blocked returns nonzero.'],
 'content lookup':['Read','<source> <ID> [--compact [--filter <value>]]','Trace a recorded ID to its source.'],
 'content impact':['Read','<source> (<ID> | --file <path>) [--column name] [--code root [--product <root|all>] [--scope-manifest <file>]]','Trace dependent records and test candidates. Use one entity ID for a column. Repeat --product for individual roots. Import-only candidates have no confirmed assertion.'],
 'content update':['Write','<source> [--dry-run] [--allow-legacy-index]','Preview index changes with --dry-run before writing.'],
 'content recover':['Preview','<source> [--source <relative-project-file>] [--confirm <token>]','Review the repair plan before confirming. --source previews retirement of a project file.'],
 'content checkpoint':['Read / Write','<source> (list | preview <id> | create | restore <id> <new-folder> [--file <relative-path>])','List and preview read existing checkpoints. Create saves a copy. Restore writes a separate folder.'],
 architecture:['Read','<source> [--strict]','Check mapped architecture.'],
 'context code':['Read','<root> <ID|file|symbol|term> [--product root] [--revision hash] [--offset N] [--impact] [--budget N] [--delta --baseline hash] [--cursor token] [--no-index] [--peer root] [--location folder] [--language name] [--entity type] [--in-product root] [--to target --mode structure|execution|related --direction forward|reverse --depth N --kind list]','Find selected static evidence, callers and destinations.'],
 'context index':['Read','<source> [--file <path>] [--compact]','List available sections.'],
 'context search':['Read','<source> <query> [--file <path>] [--compact]','Search the source index.'],
 'context read':['Read','<source> <file> [--section <heading>]','Read a file or a named section.'],
 'context route':['Preview','<source> <topic> [--preview | --remember] [--task <ID>]','Preview a context selection. --remember records local task history.'],
 'context handoff':['Read','<source> <file> [--focus <ID> | --section <heading>]','Read work and review context.'],
 'context studio':['Read','<source> project | packages [ID] | resume <ID> | overview | changes | flow | handoff [--screen <ID>]','For project, packages or resume use --compact. Resume accepts --revision <ID> and --remember to record local history.'],
 'context history':['Read','<source> [--task <ID>]','Inspect local measurements.'],
 'context log':['Read','<source> <file> [--from <line> --to <line>]','Review error patterns.'],
 'context usage':['Write','<source> <approved-log.jsonl> --task <ID> --from <ordinal> --to <ordinal>','Save usage counters for an approved range.'],
 export:['Write','<source> (--export-preview | --out <new-folder> [--plan <file>])','Preview the selection first. Default exports are internal and may contain private content.'],
 redact:['Write','<source> <input.png> <masked.png> <x,y,width,height> [...]','Save a separate redacted image.'],
 scan:['Write','<code-folder> (<new.json> [--canvas <new.html>] | --apply <source> | --forget-cache) [--incremental] [--product <root|all>] [--scope-manifest <file>] [--decisions <file>] [--deep <operation-id>] [--compare <scan.json>]','Preview routes, features, APIs, tests and stack. Optionally export an offline full-stack canvas outside the project. Apply only screens to an empty canvas.'],
 baseline:['Write','<source> (--dry-run | --apply [--replace] | <new.json>) <files...>','Provide files after the selected mode. Preview with --dry-run.'],
 capture:['Write','<source> <loopback-http-url> --apply <screen-IDs...> [--revision <ID>]','Capture web screens. Legacy models also accept an output JSON path instead of --apply.'],
 choose:['Preview','<source> B (--screen <ID> | --exploration <ID>) | --pick <ID>=A [--pick <ID>=B]','Review the scope before adding --confirm --ticket <ticket> to save a selection.'],
 prototype:['Write','<source> --screen <ID> --source <path> --revision <ID> (--url <url> | --native <target>) --view <ID>=<image>','Registration writes a prototype. Preview approval separately with --screen <ID> --approve --reason <text>. Add --confirm --ticket <ticket> only after review.']
}
const flags='Use --debug for technical details. Use --source-here to keep the selected folder when it contains .room.'
const start=()=>[
 'Genora Studio',
 'Run node open.mjs <command> --help for options. Use a project’s .room folder or an existing legacy source.',
 '  Read      node open.mjs content audit "./project/.room" --compact',
 '  Preview   node open.mjs "./project/.room" --read-only --port 0',
 '  Write     node open.mjs init "<absolute-project-path-outside-genora>/.room" "My project" --capabilities web,api',
 'Read refers to project sources. Studio may prepare its local runtime. Run node open.mjs doctor to check it.',
 ...[...new Set(Object.keys(commands).map(k=>k.split(' ')[0]))].map(name=>{
  const item=commands[name]
  const actions=Object.keys(commands).filter(k=>k.startsWith(name+' ')).map(k=>k.split(' ')[1])
  return '  '+name.padEnd(14)+(item?'['+item[0]+'] '+item[2].split('. ')[0]:actions.join(' | '))
 }),flags
].join('\n')

export function helpFor(args){
 const words=args.filter(x=>x!=='--debug'&&x!=='--source-here')
 const i=words.findIndex(x=>x==='--help'||x==='-h')
 if(words.length&&words[0]!=='help'&&i<0)return null
 const query=(i<0?words:words.slice(0,i)).filter((x,n)=>x!=='help'||n!==0)
 if(!query.length)return start()
 let items=Object.entries(commands).filter(([key])=>key===query[0]||key.startsWith(query[0]+' '))
 if(!items.length){
  if(words[0]==='help')return 'Unknown command. Run node open.mjs --help to list commands.'
  items=[['preview',commands.preview]]
 }
 const child=items.find(([key])=>key===query.slice(0,2).join(' '))
 if(child)items=[child]
 const rows=items.map(([key,[mode,usage,description]])=>
  ['node open.mjs',key==='preview'?'':key,usage].filter(Boolean).join(' ')+'\n  ['+mode+'] '+description)
 if(query[0]==='context')rows.push('Use --for-ai to label project data for AI consumption.')
 return [...rows,flags].join('\n')
}
