# ICHU FIND — Free-only implementation and release checklist

Status: planning checklist only. No implementation or production change is authorized by this document.
Target branch: development/super-app-foundation.

## 1. Non-negotiable cost boundary

- Use the existing GitHub repository and its available free CI capacity where permitted by current account limits.
- Do not create a Supabase paid branch, paid project, paid compute, paid add-on, or billable third-party account.
- Do not enable a service merely because it has a free trial or temporary credits.
- Before using any external service, verify that the required feature and expected usage are genuinely free, not just a trial.
- If a required secure capability cannot be provided free, pause that capability and report the blocker. Do not silently substitute an unsafe client-side implementation.
- Normal user internet/data charges may still apply and must be disclosed.

## 2. Work that can proceed without touching production

- Maintain design, workflow, schema, RLS, RPC, moderation, and security-test documentation in the development branch.
- Run static syntax, localization-key, document consistency, and safe-build checks in GitHub Actions.
- Build UI components against mocked fixtures only after the UX and API contract are stable; label fixtures as test data and ensure they cannot be mistaken for live listings.
- Add unit tests for form validation, status transitions, localization, RTL layout, and client-side display redaction.
- Review dependency licenses, maintenance status, bundle size, and whether a dependency adds a paid service.
- Prepare Android Chrome/PWA manual test instructions.

These activities must not read or write production user data.

## 3. Blockers before backend implementation

Do not implement backend endpoints or run SQL until all are resolved:

- A genuinely free, isolated Supabase test environment is available, or a safe local PostgreSQL/Supabase-compatible test setup is documented and verified.
- The exact schema, status values, ownership rules, and deletion/retention policy are agreed across all design documents.
- RLS and SQL grants are specified together; no reliance on RLS alone.
- Every privileged RPC has a fixed argument contract, authorization rule, search_path, execute-grant policy, and abuse/rate-limit plan.
- Moderator appointment and revocation are restricted to authorized administrators and fully audited.
- Image upload has a safe free processing path for MIME validation, decoding/re-encoding, EXIF removal, size limits, and storage isolation. If not, defer image uploads in v1.
- Contact-request visibility and accepted-contact handoff are defined without exposing phone/email or allowing arbitrary member enumeration.
- Retention, report access, audit retention, account deletion, and abuse-evidence exceptions are documented.

## 4. Build sequence after blockers clear

1. Create isolated test fixtures and automated authorization tests.
2. Implement schema and indexes in the isolated environment only.
3. Apply least-privilege grants and deny-by-default RLS.
4. Implement narrowly scoped RPC/server endpoints and test revoked moderator behavior.
5. Implement private Storage upload/download path, or ship v1 without images if safe processing is not available.
6. Implement UI against the agreed API contract.
7. Run security tests for anonymous, owner, requester, unrelated member, active moderator, revoked moderator, and unrelated Community moderator.
8. Run localization, RTL, accessibility, mobile, and PWA regression tests.
9. Obtain explicit approval before any production migration or deployment.

## 5. Acceptance criteria

### Listings
- Anonymous users cannot create, edit, or enumerate private member data.
- Members can read only approved public listing fields.
- Only the owner can edit or close their own listing.
- Pending, rejected, resolved, and closed listings do not appear as active public listings.
- Exact location and contact data never appear in API responses or rendered HTML.

### Contact requests
- Only the intended listing owner and requester can read a request.
- An unrelated member cannot guess IDs to read, update, accept, or delete requests.
- Duplicate requests and spam are rate-limited server-side.
- Blocking prevents new contact initiation in both directions as defined by the product policy.
- Accepting a request does not expose phone number, email, or unrelated chat history.

### Reports and moderation
- A reporter can read only their own report's safe status.
- A normal member cannot list reports or moderation notes.
- A Community moderator has no ICHU FIND moderator powers by virtue of Community membership.
- Revoked moderators lose access on the next server-side authorization check.
- Every moderation action is auditable and cannot be silently edited by a client.

### Images
- Storage is private; no public bucket or guessable public object URL.
- Upload paths are bound to the authenticated owner and listing.
- File type is verified by content, not filename alone.
- EXIF/GPS metadata is removed before any image is shown to another member.
- If any of these controls cannot be verified, image upload remains disabled.

### Reliability and UX
- Offline, timeout, upload failure, validation, and permission errors are clear and recoverable.
- UI never reports success before server confirmation.
- Malayalam, English, Arabic, Hindi, and Urdu are complete; Arabic and Urdu layouts are genuinely RTL.
- Android Chrome and installed PWA pass the same core flows.
- No fabricated listing, request, report, notification, or delivery state appears in the interface.

## 6. Production release checklist

A production release requires all of the following:

- [ ] Free isolated test environment and reproducible test evidence.
- [ ] Security review of schema, grants, RLS, RPC, Storage, and moderation authority.
- [ ] Automated adversarial tests passing.
- [ ] Privacy, retention, moderation, and incident-response documents approved.
- [ ] UI and accessibility regression complete on Android.
- [ ] Explicit user approval for production migration/deployment.
- [ ] Backup/rollback plan and post-deployment verification plan.
- [ ] Confirmed no paid dependency, trial conversion, or usage-based billing.

## 7. Current status

At the time this checklist was added, ICHU FIND remains documentation-only on the development branch. No production database objects, Storage buckets, policies, RPCs, Edge Functions, or UI have been created or deployed. A paid Supabase branch was not created; the free-only constraint means backend implementation must wait until an isolated no-cost test path is verified.


## 8. Latest automated validation record

- Current PR head at validation: `2a6cc70fb2c306502878efd241872b32e91e3d0d`.
- GitHub Actions workflow: `ICHU feature guide validation`.
- Run: #72 (`50464597910`), completed with `success` on 2026-12-19.
- This is limited to the workflow's automated checks. It is not evidence of a live backend, SQL/RLS security, end-to-end feature behavior, or Android/PWA manual testing.
- Recheck CI after any subsequent commit; a successful earlier run does not validate later changes.
