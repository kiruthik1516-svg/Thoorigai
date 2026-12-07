-- Plain invoice numbers: INV plus eight digits (INV00000011) for every payment.
--
-- New payments used to be numbered TAI/<year>/INVnnnnnn, and the balances imported from the old
-- spreadsheet carried OPENING-<register id>. Both now come from the same series. Numbers the old system
-- issued (INV11121424 and the like) are left alone: those documents are already with the students.
--
-- The imported opening balances were never GST invoices and still print as receipts. The app now knows
-- them by their payment type ("Opening balance (imported)"), not by the OPENING- prefix.

create or replace function public.generate_invoice_number()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.invoice := 'INV' || lpad(nextval('public.invoice_seq')::text, 8, '0');
  return new;
end
$$;

-- Renumber the imported opening balances, in register order. Safe to run twice: once renamed, no
-- OPENING- rows are left to pick up.
do $$
declare
  r record;
begin
  for r in
    select id from public.payments where invoice like 'OPENING-%' order by student_register_id, id
  loop
    update public.payments
       set invoice = 'INV' || lpad(nextval('public.invoice_seq')::text, 8, '0')
     where id = r.id;
  end loop;
end
$$;
