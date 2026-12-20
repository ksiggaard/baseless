# Release notes

Notes for a release live here as `docs/releases/<version>.md` (for example
`docs/releases/0.2.1.md`). They are written locally from the diff, ADRs and
commit log — no external LLM/API key is involved.

The release workflow (`.github/workflows/release.yml`) uses the committed file
verbatim as the GitHub Release body when it exists. If it is missing (or
empty), the workflow falls back to deterministic notes grouped from the
commit subjects between the previous `release-*` tag and `HEAD`, so a tag never
blocks on a missing notes file.

## Release checklist

1. Bump the version in `package.json`, `package-lock.json` and
   `docs/guide/workspace.json` (semver: MAJOR for a breaking workspace/format
   change, MINOR for features, PATCH for fixes).
2. Write `docs/releases/<version>.md` (short summary, then `## Breaking Changes`
   / `## Features` / `## Fixes` as needed).
3. Commit, then tag and push:
   ```bash
   git tag release-<version>
   git push origin main release-<version>
   ```
4. Watch the `Release` workflow: it creates the GitHub Release with the
   AppImage, dmg, zip, Windows installer and `SHA256SUMS.txt`.

To check what the workflow would publish without tagging:

```bash
node scripts/release-notes.mjs --version <version> --previous-tag release-<prev>
```
