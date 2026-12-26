-- PEMERIKSAAN BACA-SAJA: Buku Kas Divisi V1.6.
select
  to_regclass('public.cash_transactions') as cash_transactions_table,
  (select relrowsecurity from pg_class where oid = to_regclass('public.cash_transactions')) as cash_rls_enabled,
  to_regclass('public.cash_transaction_audit') as cash_audit_table,
  (select relrowsecurity from pg_class where oid = to_regclass('public.cash_transaction_audit')) as audit_rls_enabled,
  (select public from storage.buckets where id = 'cash-transaction-receipts') as receipt_bucket_is_public,
  (select file_size_limit from storage.buckets where id = 'cash-transaction-receipts') as receipt_bucket_file_size_limit,
  (select count(*) from pg_policies where schemaname = 'public' and tablename = 'cash_transactions') as cash_table_policy_count,
  (select count(*) from pg_policies where schemaname = 'public' and tablename = 'cash_transaction_audit') as cash_audit_policy_count,
  (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname ilike '%bukti kas%') as receipt_storage_policy_count;

select
  trigger_name,
  event_manipulation,
  action_timing
from information_schema.triggers
where event_object_schema = 'public'
  and event_object_table in ('cash_transactions')
order by trigger_name, event_manipulation;

select
  count(*) filter (where status = 'posted' and transaction_type = 'income') as total_income_count,
  count(*) filter (where status = 'posted' and transaction_type = 'expense') as total_expense_count,
  count(*) filter (where status = 'voided') as voided_count
from public.cash_transactions;
