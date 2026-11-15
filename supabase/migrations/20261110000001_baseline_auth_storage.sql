-- Objects outside the public/private schemas that supabase db dump does not capture:
-- the auth.users trigger, storage buckets, and storage.objects RLS policies.
SET search_path = public, extensions;

CREATE TRIGGER auto_link_player_trigger AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.auto_link_player_by_email();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('code_of_conducts', 'code_of_conducts', 'f', null, null) on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('documents', 'documents', 't', 10485760, '{application/pdf,image/jpeg,image/png,image/gif,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/plain}'::text[]) on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('flyers', 'flyers', 't', null, null) on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('meeting_minutes', 'meeting_minutes', 'f', null, null) on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('profile-photos', 'profile-photos', 't', 2097152, '{image/jpeg,image/png,image/webp}'::text[]) on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('scorecard-images', 'scorecard-images', 't', null, null) on conflict (id) do nothing;

create policy "Allow admin to delete documents" on storage.objects as PERMISSIVE for DELETE to authenticated using (((bucket_id = 'documents'::text) AND ((auth.jwt() ->> 'role'::text) = 'admin'::text)));
create policy "Allow admin to update documents" on storage.objects as PERMISSIVE for UPDATE to authenticated using (((bucket_id = 'documents'::text) AND ((auth.jwt() ->> 'role'::text) = 'admin'::text)));
create policy "Allow admin to upload documents" on storage.objects as PERMISSIVE for INSERT to authenticated with check (((bucket_id = 'documents'::text) AND ((auth.jwt() ->> 'role'::text) = 'admin'::text)));
create policy "Allow authenticated delete from flyers bucket" on storage.objects as PERMISSIVE for DELETE to authenticated using ((bucket_id = 'flyers'::text));
create policy "Allow authenticated update in flyers bucket" on storage.objects as PERMISSIVE for UPDATE to authenticated using ((bucket_id = 'flyers'::text)) with check ((bucket_id = 'flyers'::text));
create policy "Allow authenticated upload to flyers bucket" on storage.objects as PERMISSIVE for INSERT to authenticated with check ((bucket_id = 'flyers'::text));
create policy "Anyone can view scorecard images" on storage.objects as PERMISSIVE for SELECT to public using ((bucket_id = 'scorecard-images'::text));
create policy "Authenticated users can upload scorecard images" on storage.objects as PERMISSIVE for INSERT to authenticated with check ((bucket_id = 'scorecard-images'::text));
create policy "Profile photos are publicly readable" on storage.objects as PERMISSIVE for SELECT to authenticated using ((bucket_id = 'profile-photos'::text));
create policy "Users can delete own scorecard images" on storage.objects as PERMISSIVE for DELETE to authenticated using ((bucket_id = 'scorecard-images'::text));
create policy "Users can delete their own profile photo" on storage.objects as PERMISSIVE for DELETE to authenticated using (((bucket_id = 'profile-photos'::text) AND (EXISTS ( SELECT 1
   FROM player_auth_mappings pam
  WHERE ((pam.auth_user_id = auth.uid()) AND (pam.player_id = storage_profile_photo_player_id(objects.name)))))));
create policy "Users can update own scorecard images" on storage.objects as PERMISSIVE for UPDATE to authenticated using ((bucket_id = 'scorecard-images'::text));
create policy "Users can update their own profile photo" on storage.objects as PERMISSIVE for UPDATE to authenticated using (((bucket_id = 'profile-photos'::text) AND (EXISTS ( SELECT 1
   FROM player_auth_mappings pam
  WHERE ((pam.auth_user_id = auth.uid()) AND (pam.player_id = storage_profile_photo_player_id(objects.name))))))) with check (((bucket_id = 'profile-photos'::text) AND (EXISTS ( SELECT 1
   FROM player_auth_mappings pam
  WHERE ((pam.auth_user_id = auth.uid()) AND (pam.player_id = storage_profile_photo_player_id(objects.name)))))));
create policy "Users can upload their own profile photo" on storage.objects as PERMISSIVE for INSERT to authenticated with check (((bucket_id = 'profile-photos'::text) AND (EXISTS ( SELECT 1
   FROM player_auth_mappings pam
  WHERE ((pam.auth_user_id = auth.uid()) AND (pam.player_id = storage_profile_photo_player_id(objects.name)))))));
create policy "allow admins read meeting_minutes" on storage.objects as PERMISSIVE for SELECT to public using (((bucket_id = 'documents'::text) AND (auth.role() = 'authenticated'::text) AND is_auth_admin(auth.uid())));
create policy "allow admins to insert code_of_conducts" on storage.objects as PERMISSIVE for INSERT to public with check (((bucket_id = 'code_of_conducts'::text) AND (auth.role() = 'authenticated'::text) AND is_auth_admin(auth.uid())));
create policy "allow admins to insert documents" on storage.objects as PERMISSIVE for INSERT to public with check (((bucket_id = 'documents'::text) AND (auth.role() = 'authenticated'::text) AND is_auth_admin(auth.uid())));
create policy "allow admins to insert meeting_minutes" on storage.objects as PERMISSIVE for INSERT to public with check (((bucket_id = 'meeting_minutes'::text) AND (auth.role() = 'authenticated'::text) AND is_auth_admin(auth.uid())));
create policy "allow admins to update code_of_conducts" on storage.objects as PERMISSIVE for UPDATE to public using (((bucket_id = 'code_of_conducts'::text) AND (auth.role() = 'authenticated'::text) AND is_auth_admin(auth.uid()))) with check (((bucket_id = 'code_of_conducts'::text) AND (auth.role() = 'authenticated'::text) AND is_auth_admin(auth.uid())));
create policy "allow admins to update documents" on storage.objects as PERMISSIVE for UPDATE to public using (((bucket_id = 'documents'::text) AND (auth.role() = 'authenticated'::text) AND is_auth_admin(auth.uid()))) with check (((bucket_id = 'documents'::text) AND (auth.role() = 'authenticated'::text) AND is_auth_admin(auth.uid())));
create policy "allow admins to update meeting_minutes" on storage.objects as PERMISSIVE for UPDATE to public using (((bucket_id = 'meeting_minutes'::text) AND (auth.role() = 'authenticated'::text) AND is_auth_admin(auth.uid()))) with check (((bucket_id = 'meeting_minutes'::text) AND (auth.role() = 'authenticated'::text) AND is_auth_admin(auth.uid())));

RESET search_path;
