-- Correct community RLS predicates so permissions are scoped to the
-- actual community being joined or moderated.
--
-- Safe to re-run: policies are replaced by their stable names.
drop policy if exists "Community members join open communities" on public.chat_members;
create policy "Community members join open communities"
on public.chat_members
for insert
to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.community_settings s
    where s.chat_id = chat_members.chat_id
      and s.join_mode = 'open'
  )
);

drop policy if exists "Community admins add approved join requests" on public.chat_members;
create policy "Community admins add approved join requests"
on public.chat_members
for insert
to authenticated
with check (
  (
    exists (
      select 1
      from public.chats c
      where c.id = chat_members.chat_id
        and c.created_by = (select auth.uid())
    )
    or exists (
      select 1
      from public.community_moderators cm
      where cm.chat_id = chat_members.chat_id
        and cm.user_id = (select auth.uid())
    )
  )
  and exists (
    select 1
    from public.community_join_requests r
    where r.chat_id = chat_members.chat_id
      and r.user_id = chat_members.user_id
      and r.status = 'approved'
  )
);

drop policy if exists "Community owner moderates messages" on public.messages;
create policy "Community owner moderates messages"
on public.messages
for update
to authenticated
using (
  exists (
    select 1
    from public.chats c
    where c.id = messages.chat_id
      and c.created_by = (select auth.uid())
  )
  or exists (
    select 1
    from public.community_moderators cm
    where cm.chat_id = messages.chat_id
      and cm.user_id = (select auth.uid())
  )
)
with check (
  exists (
    select 1
    from public.chats c
    where c.id = messages.chat_id
      and c.created_by = (select auth.uid())
  )
  or exists (
    select 1
    from public.community_moderators cm
    where cm.chat_id = messages.chat_id
      and cm.user_id = (select auth.uid())
  )
);
