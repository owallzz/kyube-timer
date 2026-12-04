---
name: release
description: Cut a Kyube Timer desktop release (stable vX.Y.Z or release candidate vX.Y.Z-rc.N). Use when asked to make, cut, tag or publish a release, an RC or a new version of the desktop app. Covers version bumps, tagging, the Release workflow, the download links in the notes and publishing.
---

# Cutting a Kyube Timer release

Releases are built by `.github/workflows/release.yml` when a `v*` tag is pushed. It builds macOS (universal), Windows (x64) and Linux (x64) bundles with `tauri-action` and uploads them to a **draft** GitHub Release. A final `notes` job runs `scripts/release-notes.ts`, which puts platform-grouped download links at the top of the notes.

Pushing a tag and publishing a release are public actions. Do them only when the user asked for this release. Ask first whenever the version is not clear from the request.

## 1. Pick the version and tag

- `package.json` `version` is the single source of truth. `src-tauri/tauri.conf.json` reads it from there.
- **Stable** releases use tag `vX.Y.Z`, and that must equal `package.json`.
- **Release candidates** use tag `vX.Y.Z-rc.N` while `package.json` stays at `X.Y.Z`. The suffix is not written into the app version because Windows MSI versions must be numeric. RC bundles are therefore named `…_X.Y.Z_…`, and the release tag tells them apart. Any tag with a `-` suffix is marked as a pre-release.
- Find the next RC number with `git ls-remote --tags origin 'vX.Y.Z-rc.*'` and take N+1, starting at 1.
- For a new version, bump `version` in `package.json` in a PR first. Only `package.json` needs to change, because the Cargo crate version is not used for bundles. Get that PR merged before tagging a stable release.

The workflow's `check-version` job fails fast when the tag doesn't match `package.json`.

## 2. Preconditions

```bash
git fetch origin --tags
gh pr checks <pr>                    # if releasing from a PR branch
gh run list --branch main --limit 3  # if releasing from main
```

- The commit you tag must contain `.github/workflows/release.yml` and `scripts/release-notes.ts`, and CI must be green on it.
- Stable releases come from `main`. An RC may be tagged on a PR branch head to test that branch.
- Run `bun test` and `bun run build` locally if anything changed since CI ran.

## 3. Tag and push

```bash
git tag -a vX.Y.Z-rc.N <commit> -m "Kyube Timer vX.Y.Z-rc.N"
git push origin vX.Y.Z-rc.N
```

Instead of pushing a tag, you can start the run from the Actions tab, or with `gh workflow run release.yml --ref <branch> -f tag=vX.Y.Z-rc.N`. In that case `tauri-action` creates the tag on that branch's commit when the release is published.

## 4. Follow the run

```bash
gh run list --workflow release.yml --limit 1
gh run watch <run-id> --exit-status   # run in the background; it takes ~10-20 min
```

If a build job fails, read the log with `gh run view <run-id> --log-failed`. Fix the problem, delete the draft release and the tag, then tag again. Use the same tag only if the release was never published:

```bash
gh release delete vX.Y.Z-rc.N --yes
git push origin :refs/tags/vX.Y.Z-rc.N && git tag -d vX.Y.Z-rc.N
```

## 5. Check the draft

A draft release can report its tag as `untagged-…` until it is published, so `gh release view <tag>` and `gh release edit <tag>` may answer "release not found". Look it up through the API and match the name instead:

```bash
gh api repos/owallzz/kyube-timer/releases --jq '.[] | select(.name == "Kyube Timer vX.Y.Z-rc.N") | {id, tag_name, draft, prerelease, assets: [.assets[].name]}'
```

- Expected assets: a universal `.dmg` and `.app.tar.gz`; an `_x64-setup.exe` and `_x64_en-US.msi`; and an `.AppImage`, `.deb` and `.rpm`. When the `TAURI_SIGNING_PRIVATE_KEY` secret is set, the release also has `.sig` files and a `latest.json`, which is the auto-update manifest. The notes script leaves those out of the download links.
- Auto-update: installed apps poll `releases/latest/download/latest.json`, and GitHub serves that from the newest **published, non-pre-release** release. RCs never reach users as updates. Publishing a stable release with `make_latest=true` is what ships an update to every install. Before publishing a stable release, check that its `latest.json` exists and lists `darwin-aarch64`, `darwin-x86_64`, `windows-x86_64` and `linux-x86_64`.
- The notes must start with `## Downloads` and have one section per platform (🍎 macOS, 🪟 Windows, 🐧 Linux).
- If the notes job failed, or assets were re-uploaded, regenerate the links. This can be re-run safely, because it replaces the block between the `<!-- downloads:start/end -->` markers:

  ```bash
  bun scripts/release-notes.ts vX.Y.Z-rc.N --repo owallzz/kyube-timer --dry-run   # preview
  bun scripts/release-notes.ts vX.Y.Z-rc.N --repo owallzz/kyube-timer
  ```

- The download links use the final `/releases/download/<tag>/<file>` URL, so they return 404 while the release is still a draft. That is expected.

## 6. Publish

Use the release `id` from step 5. Setting `tag_name` again binds the draft to the tag you pushed:

```bash
# RC: stays marked as pre-release
gh api -X PATCH repos/owallzz/kyube-timer/releases/<id> -F draft=false -F prerelease=true -f tag_name=vX.Y.Z-rc.N
# Stable: marked as the latest release
gh api -X PATCH repos/owallzz/kyube-timer/releases/<id> -F draft=false -F prerelease=false -f make_latest=true -f tag_name=vX.Y.Z
```

After publishing, open one link from each platform section and check that it redirects to the download. For example: `curl -sI <link> | head -1` should print a 302.

## Signing

The auto-update signing key is a separate requirement. If the `TAURI_SIGNING_PRIVATE_KEY` secret is missing, the workflow prints a warning and skips `latest.json`. Such a release cannot update existing installs, so don't publish it as a stable release without asking the user.


Signing is optional. When the repository secrets listed in README.md ("Desktop releases") are missing, builds are unsigned and macOS builds are ad-hoc signed. Say this in the summary you give the user, so testers know to expect Gatekeeper and SmartScreen warnings.
