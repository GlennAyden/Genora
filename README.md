<img src="plugin/assets/logo.png" width="76" alt="Genora">

# Genora Framework

*Where ideas take form.*

Genora helps a team and its AI tools keep project decisions, code and test results connected across sessions. The records live in Markdown alongside the project. You can open them in Genora Studio or read them in any editor.

**Who does what?** Tell your AI assistant what you want. It checks the code, records the scope you agree on, proposes a roadmap and maps the affected screens, services and data. Within your authorization it implements and tests each task, then records the evidence. Genora Core checks the recorded IDs, relationships and evidence. Studio displays those records and highlights gaps. The AI runs in your chosen tool. Opening Studio starts no coding agent.

[Install the plugin](#install-the-plugin) · [Try Genora Studio](#try-genora-studio) · [Map an existing project](#work-with-your-own-project) · [Browse the standards](plugin/standards/README.md)

## What survives a change of agent?

Imagine you open a project for the first time. A teammate asks you to change what happens when two readers try to borrow the same book. Which button starts the request? Where does the API handle it? Which test would catch a regression?

Genora keeps those connections in the project. A developer or agent updates Markdown in `.room/` as the software changes. Stable IDs connect requirements, screens, operations, code, and test evidence. **Genora Studio** reads those records and gives the next person a map they can inspect in a local browser.

Share the project records through version control so another agent can pick up the work. This distribution includes five skills for **Codex**. Other tools can read the Markdown and follow the same standards. Each host supplies its own AI and determines how it loads instructions. In a new session, point the agent to the project records and its workflow.

The name *Genora* draws on *genesis*, a beginning, and *aurora*, the first light of dawn.

## Try Genora Studio

You can explore Studio independently of Codex. Install Git, **Node.js 22.12 or later**, and npm. The first setup may need network access. An [offline setup](plugin/skills/development-workflow/references/Installation.md) is also available. Use a kit matching the host platform and Node version. The [host matrix](plugin/RELEASE.md#cakupan-dukungan) distinguishes Windows x64 test targets from hosts that still need verification. A browser preview alone cannot verify a native app.

```sh
git clone https://github.com/GlennAyden/Genora.git
cd Genora/plugin/skills/development-workflow/scripts/change-site
node open.mjs prepare
node open.mjs doctor --strict
node open.mjs ./demo --read-only --port 0
```

Open the local URL printed in the terminal. In **Experience → Screens**, select a screen in the bundled legacy demo. Press **Ctrl+C** to stop the server.

### Trace one feature

For the [book lending example](plugin/skills/studio-content/references/Examples.md), replace `<parent>` with an absolute path to an existing directory outside Genora. Choose an unused folder name for `book-loans`. Run these commands from the same `change-site` directory.

```sh
node open.mjs example "<parent>/book-loans"
node open.mjs "<parent>/book-loans/.room" --read-only --port 0
```

Open **Features → FEAT-001** (*Pinjam buku*, or *Borrow a book*). Follow the recorded links in **Engineering → Integration** and **Validation**.

```mermaid
flowchart LR
    F["FEAT-001<br/>Borrow a book"] --> A["ACT-001<br/>Borrow button"]
    A --> O["API-001<br/>POST /loans"]
    O --> D["DB-001<br/>loans"]
    T["TC-001<br/>One loan ID"] -. checks .-> O
```

The contract specifies a `409` response when the book is already on loan. `TC-001` covers a successful loan. **The missing case is the second reader’s request.** You now know which contract to inspect and which test to add. The sample uses simulated data and records no test runs.

## Install the plugin

Use a Codex CLI with plugin support. [Clone this repository](#try-genora-studio) if you have not already, then run these commands from its root. Studio setup is optional for the skills.

```sh
codex plugin marketplace add .
codex plugin add genora@genora-local
codex plugin list --marketplace genora-local
```

Check that the last command lists Genora as installed and enabled. Keep the clone in place as the marketplace source. Start a new Codex session if the skills do not appear. The skills include their own references and work independently of Studio and Obsidian. Some guides and examples are in Indonesian.

## Choose a skill

| Skill | Example request |
| --- | --- |
| [Development Workflow](plugin/skills/development-workflow/SKILL.md) | Plan the concurrent borrowing change. Define the expected behavior and regression tests. |
| [Studio Content](plugin/skills/studio-content/SKILL.md) | Trace `FEAT-001` to its API and tests. Show me which links still need evidence. |
| [Academic Writing Workflow](plugin/skills/academic-writing-workflow/SKILL.md) | Review the argument in this chapter and identify unsupported conclusions. |
| [Academic Linguistic](plugin/skills/academic-linguistic/SKILL.md) | Revise unclear sentences, then check the result against the original claims and citations. |
| [Academic Formatting](plugin/skills/academic-formatting/SKILL.md) | Apply my institution’s template to headings, tables, and page numbers. |

See the [plugin guide](plugin/README.md) for exact skill names, a dashboard example, and the update workflow.

## Work with your own project

Run commands from [`change-site`](plugin/skills/development-workflow/scripts/change-site/). Replace placeholders with absolute paths. Use the row that matches your starting point.

| Starting point | First action |
| --- | --- |
| New project in an existing folder | `node open.mjs init "<repo>/.room" "My project" --capabilities web,api` creates records and a managed project workflow block in `AGENTS.md`. Adjust or omit the capabilities to match the project. |
| Existing code without Genora records | `node open.mjs scan "<repo>" "<outside>/scan.json"` writes a new inventory outside the repository. Review the candidates before creating documentation. |
| Existing `.room` or legacy Markdown and `studio.json` | `node open.mjs content audit "<docs>" --compact` inspects the current records in place. |
| Existing records and a code checkout | `node open.mjs content import "<docs>" --code "<repo>"` previews mappings, missing information, and any proposed conversion. |

**Scanning is static.** It can find routes, handlers, references to data models, and test declarations within the selected scope. Review those suggestions against the code. A model name alone cannot establish the physical database schema. The scanner does not run the application or its tests.

Once you have project records, set `<docs>` to the existing documentation directory, such as `<repo>/.room`. From `change-site`, run the following command and open the printed local URL.

```sh
node open.mjs "<docs>" --read-only --port 0
```

In **Health → Import checks**, inspect each result separately. An accepted import can still have an unverified build or no runtime evidence. The [import guide](plugin/skills/studio-content/references/Import.md) covers multi-product repositories, partial checkouts, and migration on a separate copy.

## Project standards

New projects use six domains — **Product**, **Experience**, **Engineering**, **Delivery**, **Validation**, and **Operations**. Keep each fact in its owning domain and reference its ID elsewhere. For each change, update the affected records, add actual test results, and refresh the index. The [12 shared standards](plugin/standards/README.md) guide those decisions.

[First steps](plugin/skills/development-workflow/references/FirstSteps.md) · [Updating a project](plugin/skills/studio-content/references/Update.md) · [Architecture](plugin/standards/07-engineering/architecture.md) · [Regression evidence](plugin/standards/10-evidence/standard.md)

## Continue a feature across sessions

From the generator directory, use `node open.mjs project detect "<repo>"` to identify the current source. On a new, authorized project, `project start` creates the records and instructions. On an existing repository it inspects the allowed code and returns a preview. Project rules apply when the host reads them. A developer or agent still needs to update the owning records.

| Question | Command |
|---|---|
| What should I read for this fix? | `node open.mjs project handoff "<repo>" --id FEAT-001 --goal fix` |
| Which actions and tests use this table? | `node open.mjs project trace "<repo>" --id DB-001` |
| Which tests cover a changed column? | `node open.mjs content impact "<repo>/.room" DB-001 --column total --code "<repo>"` |
| What is still outstanding for this change? | `node open.mjs project check "<repo>" --workflow --change CHG-001` |
| Did the feature documentation change with the code? | `node open.mjs project check "<repo>" --feature FEAT-001` |
| Which targets have matching runtime evidence? | `node open.mjs project matrix "<repo>"` |

Replace example IDs with those from your records. In **Engineering → Integration → Architecture**, choose an operation and follow its documented steps, then focus a table to inspect its foreign keys. For repeated scans, see the [local cache and its limits](plugin/skills/studio-content/references/Update.md#pemeriksaan-inkremental).

## Releases and versioning

[Genora 4.5.0](plugin/RELEASE.md) connects Workspace and Development. Follow a task from a release to its test evidence, or open the matching screen variant from a design decision. The [full-stack canvas](plugin/skills/studio-content/references/Import.md#peta-full-stack) and code graph help trace a change across the interface, services and data. Existing projects and Classic Studio links remain available. The clone instructions above follow `main`.

Genora keeps one working version throughout an iteration. The [manifest](plugin/.codex-plugin/plugin.json) gives the checkout version, and the [source snapshot](plugin/source-snapshot.json) records package hashes. See [versioning](plugin/skills/development-workflow/references/Versioning.md) for release decisions and the [installation guide](plugin/skills/development-workflow/references/Installation.md) for upgrades and recovery.

## License

Genora’s original code and documentation are available under the [MIT License](plugin/LICENSE) © 2026 Glenn Ayden. [Third-party components](plugin/THIRD-PARTY.md) retain their respective licenses.
