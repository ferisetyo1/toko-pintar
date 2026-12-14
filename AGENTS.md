<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- lifecycle-contract:start -->
## Software development lifecycle (feri-lifecycle)

This repository follows a **nine-stage lifecycle**. Every product, design, and
engineering change moves through it in order. Do not skip stages and do not
write implementation code before the earlier stage artifacts exist.

1. `/brainstorming` → `.scratch/<feature>/discovery.md`
2. `/to-spec` → `.scratch/<feature>/spec.md`
3. `/ux-design` → `.scratch/<feature>/design.md` (+ design file)
4. `/architecture` → `.scratch/<feature>/architecture.md` (+ ADR if irreversible)
5. `/to-tickets` → `.scratch/<feature>/issues/NN-*.md`
6. `/quality-audit spec` → `docs/quality-audit/`
7. `/implement` / `/tdd` → tickets `Status: done` + integration branch
8. `/code-review`, `/quality-audit`, `/ui-review`, `/accessibility-review`
9. `/release-docs` (+ `/pr`)

Not sure where you are? Run `/lifecycle` (or load the `lifecycle` skill). It
reads the artifacts and names the exact next command. It recommends; it does not
execute a stage.

### Hard rules

- **Quality gates always run.** Stages 6 and 8 may be compressed for small work,
  but never skipped silently. If skipped, state the risk and record the owner's
  decision.
- **Artifacts must be fresh.** A spec from last week with code from today is a
  finding, not a green light. Check dates, not just presence.
- **No UI code before design.** Stage 3 (design doc + design file) must exist
  before UI implementation.
- **Agents without a stage skill** say so and offer the closest available
  alternative; they never fake a stage.
- **Bug-fix-only work** skips stages 1–4: diagnose, then `/implement`.

Tracker conventions live in `docs/agents/issue-tracker.md`; triage roles in
`docs/agents/triage-labels.md`; glossary/ADR rules in `docs/agents/domain.md`.
On first install run `/setup-lifecycle` to create them.
<!-- lifecycle-contract:end -->

