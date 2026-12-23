-- Fix remaining community RLS predicates that compared an inner
-- table's chat_id to itself instead of the row being authorized.

drop policy if exists "Owners review join requests" on public.community_join_requests;
create policy "Owners review join requests"
on public.community_join_requests
for update
to authenticated
using (
  exists (
    select 1 from public.chats c
    where c.id = community_join_requests.chat_id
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
for insert
to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.community_settings s
    where s.chat_id = community_join_requests.chat_id
      and s.join_mode = 'approval'
  )
);

drop policy if exists "Users view own join requests or owners review" on public.community_join_requests;
create policy "Users view own join requests or owners review"
on public.community_join_requests
for select
to authenticated
using (
  user_id = (select auth.uid())
  or exists (
    select 1 from public.chats c
    where c.id = community_join_requests.chat_id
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
for select
to authenticated
using (
  user_id = (select auth.uid())
  or exists (
    select 1 from public.chats c
    where c.id = community_moderators.chat_id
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
for update
to authenticated
using (
  exists (
    select 1 from public.chats c
    where c.id = community_reports.chat_id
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
for insert
to authenticated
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
for select
to authenticated
using (
  reporter_id = (select auth.uid())
  or exists (
    select 1 from public.chats c
    where c.id = community_reports.chat_id
      and c.created_by = (select auth.uid())
  )
  or exists (
    select 1 from public.community_moderators cm
    where cm.chat_id = community_reports.chat_id
      and cm.user_id = (select auth.uid())
  )
);
