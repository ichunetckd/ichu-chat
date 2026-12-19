-- ICHU CHAT Community RLS scope remediation candidate
-- REVIEW ONLY. NOT APPLIED TO SUPABASE. NOT READY FOR DEPLOYMENT.
-- Do not execute until the complete access model is reviewed and tests run with
-- separate accounts across at least two communities.
--
-- IMPORTANT: This only scopes row access by community_id. It does NOT yet
-- restrict which columns authenticated users may change in join requests or
-- reports. Add and test field-level controls before turning this into a real
-- migration. In particular, reporters must not self-approve reports, and
-- reviewers must not rewrite reporter/target/content fields.
--
-- Goal: replace tautological alias self-comparisons with correlations to the
-- protected row's chat_id. This file intentionally does not change grants,
-- triggers, Auth settings, secrets, or any production data.

begin;

drop policy if exists "Community admins add approved join requests" on public.chat_members;
create policy "Community admins add approved join requests"
on public.chat_members
for insert to authenticated
with check (
  (
    exists (
      select 1 from public.chats c
      where c.id = chat_members.chat_id
        and c.created_by = (select auth.uid())
        and c.chat_type = 'community'
    )
    or exists (
      select 1 from public.community_moderators cm
      where cm.chat_id = chat_members.chat_id
        and cm.user_id = (select auth.uid())
    )
  )
  and exists (
    select 1 from public.community_join_requests r
    where r.chat_id = chat_members.chat_id
      and r.user_id = chat_members.user_id
      and r.status = 'approved'
  )
);

drop policy if exists "Community members join open communities" on public.chat_members;
create policy "Community members join open communities"
on public.chat_members
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.chats c
    join public.community_settings s on s.chat_id = c.id
    where c.id = chat_members.chat_id
      and c.chat_type = 'community'
      and s.join_mode = 'open'
  )
);

drop policy if exists "Owners review join requests" on public.community_join_requests;
create policy "Owners review join requests"
on public.community_join_requests
for update to authenticated
using (
  exists (
    select 1 from public.chats c
    where c.id = community_join_requests.chat_id
      and c.chat_type = 'community'
      and c.created_by = (select auth.uid())
  )
  or exists (
    select 1 from public.community_moderators cm
    where cm.chat_id = community_join_requests.chat_id
      and cm.user_id = (select auth.uid())
  )
)
with check (
  exists (
    select 1 from public.chats c
    where c.id = community_join_requests.chat_id
      and c.chat_type = 'community'
      and c.created_by = (select auth.uid())
  )
  or exists (
    select 1 from public.community_moderators cm
    where cm.chat_id = community_join_requests.chat_id
      and cm.user_id = (select auth.uid())
  )
);

drop policy if exists "Users request community membership" on public.community_join_requests;
create policy "Users request community membership"
on public.community_join_requests
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.chats c
    join public.community_settings s on s.chat_id = c.id
    where c.id = community_join_requests.chat_id
      and c.chat_type = 'community'
      and s.join_mode = 'approval'
  )
);

drop policy if exists "Users view own join requests or owners review" on public.community_join_requests;
create policy "Users view own join requests or owners review"
on public.community_join_requests
for select to authenticated
using (
  user_id = (select auth.uid())
  or exists (
    select 1 from public.chats c
    where c.id = community_join_requests.chat_id
      and c.chat_type = 'community'
      and c.created_by = (select auth.uid())
  )
  or exists (
    select 1 from public.community_moderators cm
    where cm.chat_id = community_join_requests.chat_id
      and cm.user_id = (select auth.uid())
  )
);

drop policy if exists "Read community moderators" on public.community_moderators;
create policy "Read community moderators"
on public.community_moderators
for select to authenticated
using (
  user_id = (select auth.uid())
  or exists (
    select 1 from public.chats c
    where c.id = community_moderators.chat_id
      and c.chat_type = 'community'
      and c.created_by = (select auth.uid())
  )
  or exists (
    select 1 from public.chat_members cm
    where cm.chat_id = community_moderators.chat_id
      and cm.user_id = (select auth.uid())
  )
);

drop policy if exists "Community admins update reports" on public.community_reports;
create policy "Community admins update reports"
on public.community_reports
for update to authenticated
using (
  exists (
    select 1 from public.chats c
    where c.id = community_reports.chat_id
      and c.chat_type = 'community'
      and c.created_by = (select auth.uid())
  )
  or exists (
    select 1 from public.community_moderators cm
    where cm.chat_id = community_reports.chat_id
      and cm.user_id = (select auth.uid())
  )
)
with check (
  exists (
    select 1 from public.chats c
    where c.id = community_reports.chat_id
      and c.chat_type = 'community'
      and c.created_by = (select auth.uid())
  )
  or exists (
    select 1 from public.community_moderators cm
    where cm.chat_id = community_reports.chat_id
      and cm.user_id = (select auth.uid())
  )
);

drop policy if exists "Members report community content" on public.community_reports;
create policy "Members report community content"
on public.community_reports
for insert to authenticated
with check (
  reporter_id = (select auth.uid())
  and exists (
    select 1 from public.chat_members cm
    where cm.chat_id = community_reports.chat_id
      and cm.user_id = (select auth.uid())
  )
);

drop policy if exists "Reporter and community admins view reports" on public.community_reports;
create policy "Reporter and community admins view reports"
on public.community_reports
for select to authenticated
using (
  reporter_id = (select auth.uid())
  or exists (
    select 1 from public.chats c
    where c.id = community_reports.chat_id
      and c.chat_type = 'community'
      and c.created_by = (select auth.uid())
  )
  or exists (
    select 1 from public.community_moderators cm
    where cm.chat_id = community_reports.chat_id
      and cm.user_id = (select auth.uid())
  )
);

drop policy if exists "Community owner moderates messages" on public.messages;
create policy "Community owner moderates messages"
on public.messages
for update to authenticated
using (
  exists (
    select 1 from public.chats c
    where c.id = messages.chat_id
      and c.chat_type = 'community'
      and c.created_by = (select auth.uid())
  )
  or exists (
    select 1 from public.community_moderators cm
    where cm.chat_id = messages.chat_id
      and cm.user_id = (select auth.uid())
  )
)
with check (
  exists (
    select 1 from public.chats c
    where c.id = messages.chat_id
      and c.chat_type = 'community'
      and c.created_by = (select auth.uid())
  )
  or exists (
    select 1 from public.community_moderators cm
    where cm.chat_id = messages.chat_id
      and cm.user_id = (select auth.uid())
  )
);

-- Deliberately no COMMIT: this is a review artifact, not an executable
-- production migration. Reconcile it with the app's exact UPDATE payloads,
-- grants, trigger behavior, and cross-community tests before applying.
rollback;
