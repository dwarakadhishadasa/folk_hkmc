# Bring another computer up to BMAD v7

For an AI agent (or a person) working in a checkout of this repository that was
set up before the BMAD v7 upgrade. Follow the steps in order, from the
repository root. Stop and ask the user where a step says so.

Git delivers almost everything: the v7 skills, the Mattpocock skills, `_bmad/`
and the converted planning files are all committed. **Do not** run
`npx bmad-method install`, `npx skills add`, `/bmad setup` or `/bmad migrate`
to catch up. The migration is already done, and running it again would make a
second, conflicting version of it.

## 1. Check that the upgrade is in your branch

```
git fetch origin
git ls-tree origin/dev --name-only _bmad-output/initiative-folk-hkmc
```

If the second command prints nothing, the upgrade is not on `dev` yet. Stop and
tell the user.

## 2. Protect local work, then update

1. Run `git status --short`. If there are uncommitted changes, ask the user
   whether to commit them. Do not discard them, and do not use a bare
   `git stash`: worktrees share one stash.
2. On Windows, run `git config core.longpaths true`. Some planning files have
   long names.
3. Update the branch:
   - A branch with no work of its own: `git pull --ff-only`.
   - A feature branch: `git merge origin/dev`.
4. Stage files by path. Never use `git add -A` or `git add .` here: on Windows
   it can sweep in the `apps/*/public` junctions.

## 3. Move work that used the old folders

List planning files that your branch added or changed at an old location:

```
git diff --name-only --diff-filter=AMR origin/dev...HEAD -- _bmad-output/specs _bmad-output/planning-artifacts _bmad-output/implementation-artifacts
```

For each one, look up its new home in
`_bmad-output/migration-v6-v7/path-map.tsv` (old path, tab, new path):

| What you have | What to do |
|---|---|
| A changed file listed in the map | Apply the same change to the new path, then remove the old one |
| A changed file whose new path is in `archive-v6/` | Do not edit the archive. Put the change in the matching epic or `tickets.toml` |
| A new story or build record | Add an `[[entry]]` to the epic's `tickets/tickets.toml` and put the record beside it as `story-<slug>-plan.md`, with `ticket: <entry id>` in its frontmatter |
| A new `implementation-artifacts/spec-*.md` | Leave it. Those files did not move |

If a merge conflict changes a story's status or its acceptance criteria, show
both versions to the user and let them choose.

## 4. Install uv

BMAD v7 runs its helper scripts with [uv](https://docs.astral.sh/uv/). Check
with `uv --version`. If it is missing, ask the user before installing it:

- Windows: `winget install --id astral-sh.uv -e`
- macOS: `brew install uv`
- Linux: see the uv website

Open a new terminal afterwards so that `uv` is found.

## 5. Refresh the local Hedgehog database

`.hedgehog/hedgehog.db` is not in Git, so each computer's copy still holds the
old story folders. Skip this step if this computer has no such file.

```
hedgehog status
hedgehog plan --recompile --dry-run
```

If the preview changes only `_bmad-output/` scopes, run
`hedgehog plan --recompile`. Finished tasks keep their old scopes, which is
expected. For a task that is `building`, `verifying` or `blocked`, ask the user.

## 6. Remove leftovers

- `_bmad/config.user.toml` is no longer read. If this computer still has one,
  move any personal answers to `_bmad/custom/config.user.toml`, which Git
  ignores.
- Look for BMAD v6 skills in the user's home folder, for example
  `~/.claude/skills/bmad-*` and `~/.agents/skills/bmad-*`. They can hide the
  project's v7 skills. List them for the user and ask before removing any.
- Restart the AI tool so that it reloads its skill list.

You do not need to set `active_initiative`. There is one initiative, so BMAD
finds it by itself.

## 7. Check the result

```
uv run .claude/skills/bmad/scripts/setup.py --project-root . --skill .claude/skills/bmad --status
uv run _bmad/method/scripts/tickets.py --project-root . status
node scripts/verify-program-readiness.mjs
```

All three must exit with code 0. The first should show version 7.3.0 or later,
and the second should name `initiative-folk-hkmc`. Report the commands you ran
and their real results.

## What changed for daily work

| Before (v6) | Now (v7) |
|---|---|
| `_bmad-output/specs/<spec>/` and `planning-artifacts/` | `_bmad-output/initiative-folk-hkmc/` |
| `stories.yaml`, `epics.md`, `sprint-status.yaml` | `tickets/tickets.toml`, one per level |
| Story files in `stories/` | `tickets/epic-<slug>/tickets/story-<slug>-plan.md` |
| `bmad-help` | `bmad` |
| `bmad-sprint-planning`, `bmad-create-epics-and-stories`, `bmad-spec`, `bmad-correct-course` | `bmad-agent-po` |

- See what is next: `uv run _bmad/method/scripts/tickets.py --project-root . next`.
- `archive-v6/` holds the old tracking files unchanged. Read it for history and
  do not edit it.
- The Mattpocock skills sit beside BMAD's. Before first use, run
  `/setup-matt-pocock-skills` once for the repository. Do not repeat it if its
  settings are already committed.
- Update skills in one pull request for everyone, not separately on each
  computer.
