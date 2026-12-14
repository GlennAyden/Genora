# Genora Framework maintenance

- Work from the root of the Genora checkout. Edit the plugin source under `plugin/`. The local Codex marketplace is defined in `.agents/plugins/marketplace.json`.
- Keep academic work under `academic/` and development work under `development/`. Store versioned formatting examples and experimental documents in `academic/academic playground/`.
- Keep the Codex-installed copy in Codex's default plugin cache. Install releases from `genora@genora-local` through Codex.
- Keep one working version throughout an iteration, including UI revisions, fixes, test runs, and local installs. Track changes through Git and one working entry in the local changelog. A commit, a successful test, or approval of a single screen does not close the iteration.
- The owner decides when the iteration is complete. Finalize that same version at completion. Only start a new version when a subsequent update begins after completion. Respect explicit version overrides. Use MAJOR.MINOR.PATCH for new versions according to compatibility and scope.
- Keep the manifest, Studio, local installation and source snapshot aligned. Refresh tracked hashes when packaged files change. During iteration verify a temporary build or in-memory ZIP and do not create a new release archive or tag.
- At completion save the verified package as `releases/genora-<version>.zip`, with `.codex-plugin/plugin.json` at the root. Preserve prior release archives. Publish or push only when requested and use an annotated version tag for a public release.

## Public repository

- Publish only the distributable plugin, marketplace manifest, README, repository rules and Git metadata files. Keep private project material, local history, generated previews and release archives outside version control.
- Before closure, follow the candidate and evidence checks in [release notes](plugin/RELEASE.md). The owner makes the final decision.
- Check the staged files for secrets, personal data and internal project references before pushing. Preserve the package bytes tracked by the snapshot.
