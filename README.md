<img src="plugin/assets/logo.png" width="76" alt="Genora">

# Genora Framework

*Where ideas take form.*

Genora is a Codex plugin for software development and academic writing. Its five skills help you plan a feature, trace it to code and tests, or revise a paper one pass at a time. **Genora Studio** opens your project in a local browser so you can explore Markdown documents, screen flows, and review findings together.

The name draws on *genesis*, the beginning of something new, and *aurora*, the first light of dawn.

[Genora 4.2.0 · Project Intelligence & Traceability](https://github.com/GlennAyden/Genora/releases/tag/v4.2.0) adds read-only code scanning, change impact analysis, and test suggestions with links to their source.

The 4.2.1 working version on `main` also distinguishes client navigation from HTTP redirects, traces registered worker routes, and separates test declarations from their input rows. [Read the working notes](plugin/RELEASE.md).

## Install the plugin

You need Git and a version of the Codex CLI that supports `codex plugin`.

```sh
git clone https://github.com/GlennAyden/Genora.git
cd Genora
codex plugin marketplace add .
codex plugin add genora@genora-local
codex plugin list --marketplace genora-local
```

Check that the last command lists `genora@genora-local` as installed and enabled. Keep the cloned directory in place. Codex uses it as the local marketplace source. If the skills do not appear, start a new Codex session.

The plugin includes its own guides and templates. You can use the skills without installing Obsidian or running Studio. Some linked guides are in Indonesian.

## Choose a skill

Try one of these prompts in Codex. Replace the example feature or document with your own.

| Skill | Example prompt |
| --- | --- |
| [Development Workflow](plugin/skills/development-workflow/SKILL.md) | Use `genora:development-workflow` to map the password reset flow, define acceptance criteria, and plan the work. |
| [Studio Content](plugin/skills/studio-content/SKILL.md) | Use `genora:studio-content` to trace password reset from its requirements to the screens, API, and test evidence. Flag any missing links. |
| [Academic Writing Workflow](plugin/skills/academic-writing-workflow/SKILL.md) | Use `genora:academic-writing-workflow` to review the argument in this chapter. Leave the draft unchanged. |
| [Academic Linguistic](plugin/skills/academic-linguistic/SKILL.md) | Use `genora:academic-linguistic` to find unclear passages, revise them, and check the result. Preserve my voice and citations. |
| [Academic Formatting](plugin/skills/academic-formatting/SKILL.md) | Use `genora:academic-formatting` to match the headings and table numbering to my university’s template. |

## Try Genora Studio

Studio requires **Node.js 22.12 or later**. The standard setup uses npm and may need internet access the first time. For a machine without network access, see the [offline setup guide](plugin/skills/development-workflow/references/Installation.md).

From the repository root, run the following commands to open the bundled demo in read-only mode.

```sh
cd plugin/skills/development-workflow/scripts/change-site
node open.mjs prepare
node open.mjs doctor --strict
node open.mjs ./demo --read-only --port 0
```

Open the local URL printed in your terminal. In **Experience → Screens**, select a screen to inspect its connections. Press **Ctrl+C** in the terminal to stop the server.

### Work with your own project

Run these commands from the same `change-site` directory. Replace the placeholders with absolute paths outside the Genora repository and plugin cache.

| Goal | Command |
| --- | --- |
| Create a sample project in a new folder under an existing directory | `node open.mjs example "<parent-directory>/book-loans"` |
| Initialize a new project in an existing directory | `node open.mjs init "<project-directory>/.room" "My project"` |
| Inspect an existing project without migrating it | `node open.mjs content audit "<source-directory>" --compact` |
| Preview the mappings for an existing repository | `node open.mjs content import "<source-directory>" --code "<repository>"` |
| Find affected operations and tests for a source file | `node open.mjs content impact "<source-directory>" --code "<repository>" --file "<repo-relative-path>"` |
| Preview a project without editing it | `node open.mjs "<source-directory>" --read-only --port 0` |

For an existing project, point `<source-directory>` to its `.room` folder or the legacy folder containing Markdown files and `studio.json`. Skip `init` for existing projects.

Use the [import guide](plugin/skills/studio-content/references/Import.md) to review proposed links before saving them. Static scans do not run the application or its tests. The impact report keeps recorded cases in `items` and suggested reruns in `codeImpact.testCandidates`.

For the sample above, open `<parent-directory>/book-loans/.room` and look for `FEAT-001` in **Features**. Follow the [first steps guide](plugin/skills/development-workflow/references/FirstSteps.md) or run `node open.mjs --help` for more commands.

## Project standards

New projects organize information into six domains — Product, Experience, Engineering, Delivery, Validation, and Operations. The [12 shared guidelines](plugin/standards/README.md) are available in **Review → Guidelines** or through `node open.mjs standard list`.

## Releases and versioning

See the [release notes](plugin/RELEASE.md) for platform support, upgrade instructions, and rollback steps. The [plugin manifest](plugin/.codex-plugin/plugin.json) identifies the version in your checkout. The [source snapshot](plugin/source-snapshot.json) lists the file hashes used to verify the package.

Genora keeps one working version throughout an iteration. Once the owner closes it, the next update determines whether to increment the patch, minor, or major version. Public releases use Git tags in the form `vMAJOR.MINOR.PATCH`. See the [versioning guide](plugin/skills/development-workflow/references/Versioning.md) for details.

## License

Genora’s original code and documentation are available under the [MIT License](plugin/LICENSE) © 2026 Glenn Ayden. [Third-party components](plugin/THIRD-PARTY.md) retain their respective licenses.
