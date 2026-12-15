# Genora for Codex

Genora helps a team keep project knowledge current across changes of agent, tool, and session. The project owns its Markdown, decisions, and evidence. This plugin gives Codex the skills to maintain those records and includes **Genora Studio** for exploring them locally.

[Framework overview](https://github.com/GlennAyden/Genora) · [Installation and offline use](skills/development-workflow/references/Installation.md) · [First steps](skills/development-workflow/references/FirstSteps.md) · [Release notes](RELEASE.md)

## Choose the work you want to do

Install `genora@genora-local` from the repository’s local Codex marketplace. If a standalone skill has the same name, use the plugin version for consistency. The host provides the model and reasoning settings.

| Skill | Use it to |
| --- | --- |
| [`genora:development-workflow`](skills/development-workflow/SKILL.md) | Set acceptance criteria, plan changes, implement them, and validate the completed work in batches. |
| [`genora:studio-content`](skills/studio-content/SKILL.md) | Inspect an existing repository, maintain project records, trace dependencies, and review import findings. |
| [`genora:academic-writing-workflow`](skills/academic-writing-workflow/SKILL.md) | Outline, draft, or revise academic work at the requested stage. |
| [`genora:academic-linguistic`](skills/academic-linguistic/SKILL.md) | Audit diction and coherence, apply requested corrections, and validate the revised text. |
| [`genora:academic-formatting`](skills/academic-formatting/SKILL.md) | Apply or review headings, numbering, captions, references, and other elements present in the document. |

An academic task can start with a single document. A software project can use the two development skills together. For example, give Codex this request in a project that already uses Genora.

> Use `genora:development-workflow` and `genora:studio-content` to add a dashboard after login. Reuse existing feature IDs where they apply. Trace navigation, access rules, API calls, and data dependencies. Update the affected records and show which behaviors you verified.

## Where the project knowledge lives

A new project starts with `.room/INDEX.md`, six domain files, and a `changes/` directory. Markdown holds the narrative and structured records. Studio uses their IDs to build multiple views of the same facts.

| File | What to record for the dashboard |
| --- | --- |
| `product.md` | Who can see it, what they need, and how to judge success. |
| `experience.md` | The screen, login transition, actions, and relevant loading, empty, and error states. |
| `engineering.md` | The route, frontend handler, service contract, access check, and data entities used. |
| `delivery.md` | Implementation tasks, dependencies, progress, and release work. |
| `validation.md` | Test cases, actual results by environment, defects, and regression evidence. |
| `operations.md` | Relevant monitoring, deployment conditions, and recovery steps. |

Update the affected sections as work progresses. Link to the owner of a fact from other domains. For a substantial change, keep **Proposal**, **Plan**, and **Review** under `.room/changes/<change-id>/`. A small change may need only an edit to its existing source or one additional note. Preserve the conventions of older projects.

## Open Studio

Keep credentials and personal data out of shared records and scan reports. Review reports before sharing them.

The guides and templates ship with the plugin. You can read them offline without Obsidian. Standard Studio setup uses Node.js 22.12 or later and npm. The first setup may need network access. See [installation](skills/development-workflow/references/Installation.md) for a matching offline runtime kit.

Run the commands below from [`skills/development-workflow/scripts/change-site/`](skills/development-workflow/scripts/change-site/). Replace `<docs>` with the absolute path to the project’s `.room` or legacy source folder, and `<repo>` with its code checkout.

```sh
node open.mjs prepare
node open.mjs doctor --strict
node open.mjs "<docs>" --read-only --port 0
```

Open the printed URL. Use **Features** to find an owner, **Engineering → Integration** to inspect a contract, and **Health → Import checks** to review the recorded scope. Stop the preview with **Ctrl+C**.

## Start and resume a project

Use `node open.mjs project detect "<repo>"` before choosing a workflow. On an empty project, authorized `project start "<repo>"` or `init "<repo>/.room"` creates domain records and adds managed instructions in `AGENTS.md`. On existing code, `project start` returns a read-only preview. Install project instructions separately with `project guide` when authorized. Agents must read the instructions and maintain the records. See the [activation guide](skills/development-workflow/references/Studio.md#aktivasi-proyek).

Use [project handoff](skills/development-workflow/references/Context.md#serah-terima-lintas-sesi) to pass a bounded summary between sessions. Review [documented paths](standards/08-api-database/standard.md#penelusuran-operasi) in Integration, check the [target matrix](skills/studio-content/references/Platforms.md#matriks-pemeriksaan) and run `project check` on the affected feature before refreshing the index. [Incremental scans](skills/studio-content/references/Update.md#pemeriksaan-inkremental) can reuse parsed module facts in a local cache. Keep private reports and caches out of version control.

## Trace a full-stack flow

Open **Engineering → Integration → Full-stack canvas**. Select a UI event to follow its handler and storage calls, or select a table to look up its callers. For a code-only review use two new paths outside the project.

```sh
node open.mjs scan "<repo>" "<outside>/scan.json" --canvas "<outside>/flow.html"
```

Open the HTML locally. This offline map includes internal names and source locations. See [scope and suggested paths](skills/studio-content/references/Import.md#peta-full-stack) for the limits of static observations.

## Bring an existing project into Studio

- **Only source code is available.** Run `node open.mjs scan "<repo>" "<outside>/scan.json"` with a new report path outside the repository. Review the inventory before creating project records.
- **Documentation already exists.** Run `node open.mjs content import "<docs>" --code "<repo>"` to preview proposed links and conversions. The preview preserves the source. For an approved conversion, follow the [separate-copy procedure](skills/studio-content/references/Import.md#menyiapkan-salinan).
- **You need a decision on the recorded scope.** Run `node open.mjs content accept "<docs>" --code "<repo>"`. Inspect the selected products, exclusions, and evidence. Use `--product all` when the review covers the full permitted inventory.

| Import result | How to read it |
| --- | --- |
| `accepted` | The requested import checks passed. Assess build, runtime, and release evidence separately. |
| `review` | Inspect unresolved relationships, excluded dependencies, or other limits on discovery. |
| `blocked` | Resolve the reported gaps before accepting the structured import. Historical screen mappings may still be useful. |

The last two results return a nonzero exit code. An audit can stop at the report. Updating the source or creating an index requires authorization.

## Keep a feature current

Start with the feature ID or the code path that changed. Replace the sample values below with IDs and paths from the project.

```sh
node open.mjs content lookup "<docs>" FEAT-001
node open.mjs content impact "<docs>" --code "<repo>" --file "src/features/catalog/catalog.tsx"
```

For a database change, use `node open.mjs content impact "<docs>" DB-001 --column total --code "<repo>"`. Follow the directed paths from each consumer to its tests. Open **Testing → Impact and retesting** to review required targets, earlier defects and missing evidence.

Run `node open.mjs project check "<repo>" --feature FEAT-001 --workflow` before completion. Open **Health → Workflow evidence** to see which conditions need review. The [workflow guide](<skills/development-workflow/references/Rules/04 - Batch Testing dan Perbaikan.md#bukti-penyelesaian-di-genora>) explains optional batch declarations. Running the check without the workflow, change or scale options keeps the original documentation exit policy.

Check recorded cases in `items` and suggested reruns in `codeImpact.testCandidates`. Review the code and its consumers before deciding what to test. Complete the implementation, run the planned batch, fix actionable failures together, and repeat the batch. Give each fixed bug a permanent regression test.

Record the results against the revision and environment you tested. Preview the index changes with `node open.mjs content update "<docs>" --dry-run`. Once authorized, run the command without `--dry-run` on a current project. Follow the [update guide](skills/studio-content/references/Update.md) for legacy indexes. Studio manages `.room/.genora/` and derives its views from the project records.

For the next session, leave the feature or change ID, the latest evidence, unresolved decisions, and the next action. A new agent can use [selective context](skills/development-workflow/references/Context.md) to follow those links.

<a name="standar-proyek"></a>
## Standards and maintenance

The [shared standards](standards/README.md) describe the rules. The [Studio model](skills/studio-content/references/Model.md) describes how to represent them. The [versioning guide](skills/development-workflow/references/Versioning.md) distinguishes product releases, content revisions, and schema versions.

Maintainers edit the plugin source and refresh [package hashes](source-snapshot.json) when packaged files change. Changes to external notes do not update this package automatically.

<a name="rilis-dan-lisensi"></a>
## Releases and licensing

See the [release notes](RELEASE.md) for platform support and upgrade guidance.

Original code and documentation © 2026 Glenn Ayden, [MIT License](LICENSE). See [third-party notices](THIRD-PARTY.md) for bundled components.
