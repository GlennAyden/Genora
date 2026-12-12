# Genora Framework maintenance

- Work from the root of the Genora checkout. Edit the plugin source under `plugin/`. The local Codex marketplace is defined in `.agents/plugins/marketplace.json`.
- Keep academic work under `academic/` and development work under `development/`. Store versioned formatting examples and experimental documents in `academic/academic playground/`.
- Keep the Codex-installed copy in Codex's default plugin cache. Install releases from `genora@genora-local` through Codex.
- Use `MAJOR.MINOR.PATCH` for plugin releases. Bump PATCH for backward-compatible fixes, MINOR for backward-compatible features, and MAJOR for incompatible changes. Workspace-only maintenance keeps the current plugin version if the packaged files are unchanged.
- For each release, update `plugin/.codex-plugin/plugin.json` and the version in `plugin/source-snapshot.json`. Refresh hashes for changed files tracked by the snapshot. Record releases in the local `CHANGELOG.md` and summarize public changes in an annotated version tag.
- Save the verified release as `releases/genora-<version>.zip`, with `.codex-plugin/plugin.json` at the archive root. Preserve prior releases and verify the archive against the release source before installing.

## Public repository

- Publish only the distributable plugin, marketplace manifest, README, repository rules and Git metadata files. Keep private project material, local history, generated previews and release archives outside version control.
- Check the staged files for secrets, personal data and internal project references before pushing. Preserve the package bytes tracked by the snapshot.
