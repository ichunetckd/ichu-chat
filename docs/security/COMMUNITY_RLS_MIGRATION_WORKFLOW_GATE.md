# Community RLS Remediation — Migration Workflow Gate

Status: investigation record and release gate only. This is not an executable migration and authorizes no database change.

## Findings

- The repository `main` branch has no `supabase/migrations/` directory and no Supabase deployment workflow.
- The `development/super-app-foundation` branch contains a review-only SQL candidate at `docs/sql/20261218_community_rls_scope_candidate.sql`; it is not in the canonical Supabase migration directory and is explicitly marked not ready for deployment.
- The `feature/ichu-live-foundation` branch contains documentation and UI preview work, not the canonical migration chain.
- The connected Supabase project reports 20 applied migration versions (2026-12-06 through 2026-12-19), but this history alone does not identify the authoritative source files, deployment operator, CLI version, or approval process.
- The Supabase project has only its production `main` branch available; there is no separate preview database for safe RLS mutation tests.
- GitHub Actions inspected on `main` build the Android APK and run timezone checks. No workflow was found that deploys Supabase migrations.

## Why the candidate cannot be promoted

The candidate fixes several uncorrelated RLS predicates, but its own header says it does not implement column-level protection for join requests or reports. It also does not remediate client table/default ACLs. RLS policies are permissive by default and combine with OR semantics, so every policy for each command must be reviewed as a complete set. A corrected predicate in one policy does not prove the table is safe.

## Required source-of-truth decision

Before creating a real migration, confirm all of the following:

1. Where the existing 20 migration source files are maintained and who owns them.
2. Which exact Supabase CLI version is used by the project maintainer.
3. Which role/account is authorized to apply migrations and how approvals are recorded.
4. Whether a separate Supabase project can be provisioned for disposable tests without unexpected cost. Do not create one automatically.
5. Whether the repository should adopt `supabase/migrations/` as the canonical migration history, including a reviewed baseline/catch-up strategy for the existing remote database.

Do not reconstruct historical migration files from names alone. Do not mark migrations applied or repair migration history merely to make local and remote lists match.

## Safe workflow once the source of truth is confirmed

1. Export and review the complete current schema, policies, grants, default privileges, functions, triggers, and relevant table constraints from the authorized project.
2. Establish an isolated database with disposable users A, B, owner O, moderator M, and at least two communities C1/C2.
3. Implement the full policy set, column-level write restrictions, and least-privilege grants in a migration source branch. Keep server-only push ledger access server-side.
4. Apply the migration to the isolated database only; run positive and negative PostgREST/JWT tests, SQL assertions, advisors, and existing chat regression tests.
5. Confirm the exact migration file and diff against the intended schema; review every generated GRANT/REVOKE and trigger/function change.
6. Obtain explicit user approval before any production application. Production deploy must be a separately confirmed action with a backup/rollback plan and post-deploy verification.

## CLI v3 safety note

Supabase CLI v3 changed database commands to target the local stack by default; hosted changes require an explicit remote target and confirmation. Do not copy older v2 deployment commands into automation without checking the installed version and reviewing the v3 migration guide. In particular, never run a remote reset on production.

References:
- [Supabase CLI v3 migration guide](https://supabase.com/docs/guides/local-development/cli/migrating-to-v3)
- [Supabase local development workflow](https://supabase.com/docs/guides/local-development/cli-workflows)
- [Supabase migration command reference](https://supabase.com/docs/reference/cli/supabase-migration)

## Explicit non-actions

- No SQL was executed or applied in this work.
- No production policies, grants, defaults, triggers, functions, Auth settings, secrets, or data were changed.
- No Supabase branch/project was created.
- No GitHub Pages or APK deployment was triggered.
- The `clever-task` Edge Function was not inspected or changed.
