# Issue tracker: local markdown

Specs, discovery briefs, and tickets for this repo live as markdown files in
`.scratch/`. GitHub Issues mirror the shipped tickets after release; the files
are canonical.

## Conventions

- One feature per directory: `.scratch/<feature-slug>/`
- Discovery: `.scratch/<feature-slug>/discovery.md`
- Spec: `.scratch/<feature-slug>/spec.md`
- Design: `.scratch/<feature-slug>/design.md`
- Architecture: `.scratch/<feature-slug>/architecture.md`
- Tickets: one file per ticket at
  `.scratch/<feature-slug>/issues/<NN>-<slug>.md`, numbered from `01`, never a
  single combined tickets file
- Numbering: a new ticket takes **highest existing number + 1** in that
  feature's `issues/`. Never reuse or renumber an existing file — a collision
  rewrites history an agent may already have cited.
- Triage state is a `Status:` line near the top of each ticket file (see
  `triage-labels.md` for the role strings).
- Comments and conversation history append to the bottom under a `## Comments`
  heading.

## When a skill says "publish to the issue tracker"

Create a new file under `.scratch/<feature-slug>/` (create directories as
needed). Apply the appropriate triage label as a `Status:` line.

## When a skill says "fetch the relevant ticket"

Read the file at the referenced path. The user normally passes the path or the
issue number directly.

## Frontier

A ticket is on the **frontier** when its `Blocked by:` tickets are all
`Status: done`. Work the frontier; a linear chain runs top to bottom.
