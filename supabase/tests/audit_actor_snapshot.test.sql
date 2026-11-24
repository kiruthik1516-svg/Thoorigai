-- Regression tests for 20261124100000_audit_actor_snapshot.
begin;
select plan(6);

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data, aud, role)
values ('00000000-0000-4000-8000-0000000000f1', 'snap-actor@example.test', '{"role":"staff"}', '{"full_name":"Snapshot Actor"}', 'authenticated', 'authenticated');
update public.profiles set full_name = 'Snapshot Actor', role = 'staff' where id = '00000000-0000-4000-8000-0000000000f1';

insert into public.audit_log (table_name, record_id, action, changed_by, new_values)
values ('students', gen_random_uuid(), 'insert', '00000000-0000-4000-8000-0000000000f1', '{"probe":"snapshot"}');

select is(
  (select changed_by_name from public.audit_log where new_values = '{"probe":"snapshot"}'),
  'Snapshot Actor', 'new entries store the actor name');
select is(
  (select changed_by_role from public.audit_log where new_values = '{"probe":"snapshot"}'),
  'staff', 'new entries store the actor role');

insert into public.audit_log (table_name, record_id, action, changed_by, new_values)
values ('students', gen_random_uuid(), 'insert', null, '{"probe":"system"}');
select ok(
  (select changed_by_name is null from public.audit_log where new_values = '{"probe":"system"}'),
  'system entries have no actor snapshot');

select lives_ok(
  $$delete from auth.users where id = '00000000-0000-4000-8000-0000000000f1'$$,
  'an account with audit history can be deleted');
select is(
  (select changed_by from public.audit_log where new_values = '{"probe":"snapshot"}'),
  null, 'the deleted account id is cleared from its entries');
select is(
  (select changed_by_name from public.audit_log where new_values = '{"probe":"snapshot"}'),
  'Snapshot Actor', 'the entry keeps the actor name after deletion');

select * from finish();
rollback;
