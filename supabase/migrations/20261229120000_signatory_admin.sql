-- Signatures for people with no account, managed in the app (Settings > Signature > Signatures by name).
--
-- public.signatories holds the signature images printed on invoices and certificates for people who do not sign in.
-- Until now rows were loaded with the server key by a script. An admin now adds, replaces and removes them from
-- Settings through the two functions below, which are the only way in for a signed-in user: they check the caller
-- is an active admin with a fresh sign-in code, write an audit row (never the image) and take one lock per person.
--
-- A person is the name, ignoring case and extra spaces. Each of the two documents a person signs is one row, so
-- "on invoices" and "on certificates" are the two switches; turning one off deletes that row, turning one on adds it
-- with the same picture. Nothing changes in the table itself: reading stays with admins and moderators, and the app
-- still cannot write it directly.

create function public.save_signatory(
  p_name text, p_for_invoice boolean, p_for_certificate boolean, p_image text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := (select auth.uid());
  v_name text := pg_catalog.btrim(pg_catalog.regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  v_key text := pg_catalog.lower(pg_catalog.btrim(pg_catalog.regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')));
  v_slug text;
  v_doc text;
  v_want boolean;
  v_id text;
  v_n integer;
  v_stored_name text;
  v_fallback text;
  v_before text[];
  v_after text[];
begin
  if v_actor is null then
    raise exception using errcode = '42501', message = 'Authentication is required';
  end if;
  if not exists (
    select 1 from public.profiles where id = v_actor and role = 'admin' and disabled_at is null and removed_at is null
  ) then
    raise exception using errcode = '42501', message = 'Admin access is required';
  end if;
  if not (select guard.mfa_satisfied()) then
    raise exception using errcode = '42501', message = 'Confirm your sign-in code first';
  end if;

  if v_name = '' or pg_catalog.length(v_name) > 100 or v_name ~ '[[:cntrl:]]' then
    raise exception using errcode = '22023', message = 'Enter the person''s name (up to 100 characters)';
  end if;
  if p_for_invoice is null or p_for_certificate is null or not (p_for_invoice or p_for_certificate) then
    raise exception using errcode = '22023', message = 'Choose at least one document, or remove the person';
  end if;
  if p_image is not null
     and (pg_catalog.length(p_image) > 400000 or p_image !~ '^data:image/png;base64,[A-Za-z0-9+/]+={0,2}$') then
    raise exception using errcode = '22023', message = 'The signature must be a PNG image under 400 KB';
  end if;

  -- One person at a time: two admins saving the same name must not both add a row.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('signatory:' || v_key));

  select s.name, s.image into v_stored_name, v_fallback
    from public.signatories s
   where pg_catalog.lower(pg_catalog.btrim(pg_catalog.regexp_replace(s.name, '\s+', ' ', 'g'))) = v_key
   order by s.document, s.position, s.id
   limit 1;
  if v_stored_name is null and p_image is null then
    raise exception using errcode = '22023', message = 'Choose a picture of the signature';
  end if;
  v_stored_name := coalesce(v_stored_name, v_name);

  select coalesce(pg_catalog.array_agg(distinct s.document order by s.document), '{}') into v_before
    from public.signatories s
   where pg_catalog.lower(pg_catalog.btrim(pg_catalog.regexp_replace(s.name, '\s+', ' ', 'g'))) = v_key;

  v_slug := pg_catalog.left(
    pg_catalog.btrim(pg_catalog.regexp_replace(pg_catalog.lower(v_name), '[^a-z0-9]+', '-', 'g'), '-'), 40);
  if v_slug = '' then
    v_slug := 'person';
  end if;

  foreach v_doc in array array['invoice', 'certificate'] loop
    v_want := case v_doc when 'invoice' then p_for_invoice else p_for_certificate end;
    if v_want then
      if exists (
        select 1 from public.signatories s
         where s.document = v_doc
           and pg_catalog.lower(pg_catalog.btrim(pg_catalog.regexp_replace(s.name, '\s+', ' ', 'g'))) = v_key
      ) then
        if p_image is not null then
          update public.signatories s set image = p_image
           where s.document = v_doc
             and pg_catalog.lower(pg_catalog.btrim(pg_catalog.regexp_replace(s.name, '\s+', ' ', 'g'))) = v_key;
        end if;
      else
        v_id := v_slug || '-' || v_doc;
        v_n := 1;
        while exists (select 1 from public.signatories s where s.id = v_id) loop
          v_n := v_n + 1;
          v_id := v_slug || '-' || v_doc || '-' || v_n;
        end loop;
        insert into public.signatories (id, name, document, image, position)
        values (
          v_id, v_stored_name, v_doc, coalesce(p_image, v_fallback),
          coalesce((select pg_catalog.max(s.position) from public.signatories s where s.document = v_doc), 0) + 1
        );
      end if;
    else
      delete from public.signatories s
       where s.document = v_doc
         and pg_catalog.lower(pg_catalog.btrim(pg_catalog.regexp_replace(s.name, '\s+', ' ', 'g'))) = v_key;
    end if;
  end loop;

  v_after := pg_catalog.array_remove(
    array[case when p_for_invoice then 'invoice' end, case when p_for_certificate then 'certificate' end], null);

  insert into public.audit_log (table_name, record_id, action, changed_by, old_values, new_values)
  values (
    'signatories', v_key, case when pg_catalog.cardinality(v_before) = 0 then 'insert' else 'update' end, v_actor,
    case when pg_catalog.cardinality(v_before) = 0 then null
         else pg_catalog.jsonb_build_object('name', v_stored_name, 'documents', pg_catalog.to_jsonb(v_before)) end,
    pg_catalog.jsonb_build_object('name', v_stored_name, 'documents', pg_catalog.to_jsonb(v_after),
                                  'imageChanged', p_image is not null)
  );
end $function$;

-- Removes a person's signatures (every document) from the list.
create function public.remove_signatory(p_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := (select auth.uid());
  v_key text := pg_catalog.lower(pg_catalog.btrim(pg_catalog.regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')));
  v_name text;
  v_documents text[];
begin
  if v_actor is null then
    raise exception using errcode = '42501', message = 'Authentication is required';
  end if;
  if not exists (
    select 1 from public.profiles where id = v_actor and role = 'admin' and disabled_at is null and removed_at is null
  ) then
    raise exception using errcode = '42501', message = 'Admin access is required';
  end if;
  if not (select guard.mfa_satisfied()) then
    raise exception using errcode = '42501', message = 'Confirm your sign-in code first';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('signatory:' || v_key));

  with gone as (
    delete from public.signatories s
     where v_key <> ''
       and pg_catalog.lower(pg_catalog.btrim(pg_catalog.regexp_replace(s.name, '\s+', ' ', 'g'))) = v_key
    returning s.name, s.document
  )
  select pg_catalog.min(g.name), pg_catalog.array_agg(distinct g.document order by g.document)
    into v_name, v_documents
    from gone g;
  if v_name is null then
    raise exception using errcode = 'P0002', message = 'Signature not found';
  end if;

  insert into public.audit_log (table_name, record_id, action, changed_by, old_values, new_values)
  values (
    'signatories', v_key, 'delete', v_actor,
    pg_catalog.jsonb_build_object('name', v_name, 'documents', pg_catalog.to_jsonb(v_documents)),
    null
  );
end $function$;

revoke all on function public.save_signatory(text, boolean, boolean, text) from public, anon;
revoke all on function public.remove_signatory(text) from public, anon;
grant execute on function public.save_signatory(text, boolean, boolean, text) to authenticated;
grant execute on function public.remove_signatory(text) to authenticated;
