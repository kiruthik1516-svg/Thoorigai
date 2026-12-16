-- Tests for 20261225120000_signatories: who can read and change the signature images.
begin;
select plan(5);

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data, aud, role)
values
  ('00000000-0000-4000-8000-0000000009a1', 'sg-mod@example.test', '{"role":"moderator"}', '{"full_name":"SG Moderator"}', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-0000000009a2', 'sg-staff@example.test', '{"role":"staff"}', '{"full_name":"SG Staff"}', 'authenticated', 'authenticated');

insert into public.signatories (id, name, document, image)
values ('sg-one', 'SG One', 'invoice', 'data:image/png;base64,iVBORw0KGgo=');

select throws_ok($$ insert into public.signatories (id, name, document, image)
  values ('sg-two', 'SG Two', 'invoice', 'https://example.test/x.png') $$,
  '23514', null, 'only an embedded PNG is accepted');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000009a1","role":"authenticated"}', true);
select is((select count(*)::int from public.signatories where id = 'sg-one'), 1, 'a moderator can read signatures');
select throws_ok($$ insert into public.signatories (id, name, document, image)
  values ('sg-three', 'SG Three', 'invoice', 'data:image/png;base64,iVBORw0KGgo=') $$,
  '42501', null, 'a signed-in user cannot add a signature');
select throws_ok($$ delete from public.signatories where id = 'sg-one' $$,
  '42501', null, 'a signed-in user cannot remove a signature');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000009a2","role":"authenticated"}', true);
select is((select count(*)::int from public.signatories), 0, 'staff cannot read signatures');

select * from finish();
rollback;
