# Domain docs

How the lifecycle skills consume this repo's domain documentation when
exploring the codebase.

## Before exploring, read these

- **`GLOSSARY.md`** at the repo root.
- **`docs/adr/`**: read ADRs that touch the area you are about to work in.

If either does not exist, proceed silently. Do not flag the absence or suggest
creating them upfront; `/architecture` and `/brainstorming` create glossary
entries and ADRs lazily, when a term or decision is actually resolved.

## File structure

Single-context repo:

```
/
├── GLOSSARY.md
├── docs/adr/
│   ├── 0001-neon-postgres-raw-sql.md
│   └── 0002-pin-session-auth.md
├── .scratch/toko-pintar-pos/
└── src/
```

## Use the glossary's vocabulary

When your output names a domain concept (an issue title, a refactor proposal, a
test name), use the term as defined in `GLOSSARY.md`. Do not drift to synonyms
the glossary explicitly avoids. If the concept is missing, either you are
inventing language the project does not use (reconsider) or there is a real gap
(note it for `/architecture`).

## Flag ADR conflicts

If your output contradicts an existing ADR, surface it explicitly rather than
silently overriding it.
