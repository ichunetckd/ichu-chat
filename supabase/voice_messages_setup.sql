-- ICHU CHAT: private voice-message storage setup
-- Run this script once in Supabase Dashboard > SQL Editor.
-- Audio files are private; only members of the corresponding chat can read them.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'voice-messages',
  'voice-messages',
  false,
  12582912,
  array['audio/webm','audio/ogg','audio/mp4','audio/mpeg']
)
on conflict (id) do update set
  public = false,
  file_size_limit = 12582912,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "ICHU voice upload by chat members" on storage.objects;
create policy "ICHU voice upload by chat members"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'voice-messages'
  and (storage.foldername(name))[2] = auth.uid()::text
  and exists (
    select 1 from public.chat_members cm
    where cm.chat_id::text = (storage.foldername(name))[1]
      and cm.user_id = auth.uid()
  )
);

drop policy if exists "ICHU voice read by chat members" on storage.objects;
create policy "ICHU voice read by chat members"
on storage.objects for select to authenticated
using (
  bucket_id = 'voice-messages'
  and exists (
    select 1 from public.chat_members cm
    where cm.chat_id::text = (storage.foldername(name))[1]
      and cm.user_id = auth.uid()
  )
);

drop policy if exists "ICHU voice delete by sender" on storage.objects;
create policy "ICHU voice delete by sender"
on storage.objects for delete to authenticated
using (
  bucket_id = 'voice-messages'
  and (storage.foldername(name))[2] = auth.uid()::text
  and exists (
    select 1 from public.chat_members cm
    where cm.chat_id::text = (storage.foldername(name))[1]
      and cm.user_id = auth.uid()
  )
);
