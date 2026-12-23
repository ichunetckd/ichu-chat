-- Restrict message reactions to messages the current user is allowed
-- to read. The messages table's own RLS policy remains the source of truth.

drop policy if exists "Read reactions" on public.message_reactions;
create policy "Read reactions"
on public.message_reactions
for select
to authenticated
using (
  exists (
    select 1
    from public.messages m
    where m.id = message_reactions.message_id
  )
);

drop policy if exists "Add own reactions" on public.message_reactions;
create policy "Add own reactions"
on public.message_reactions
for insert
to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.messages m
    where m.id = message_reactions.message_id
  )
);

drop policy if exists "Delete own reactions" on public.message_reactions;
create policy "Delete own reactions"
on public.message_reactions
for delete
to authenticated
using (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.messages m
    where m.id = message_reactions.message_id
  )
);
