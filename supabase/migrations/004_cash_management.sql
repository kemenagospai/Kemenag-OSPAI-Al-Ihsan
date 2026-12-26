-- Kemenag OSPAI V1.6 — Buku Kas Divisi
-- Jalankan SETELAH migration 001, 002, dan 003 berhasil.
-- Hak akses data kas hanya Admin dan Bendahara (treasurer).
-- Transaksi tidak dihapus permanen. Pembatalan hanya dapat dilakukan Admin.

begin;

do $$
begin
  if to_regclass('public.profiles') is null then
    raise exception 'Tabel public.profiles belum tersedia. Jalankan migration 001 terlebih dahulu.';
  end if;
  if to_regprocedure('private.has_any_role(text[])') is null then
    raise exception 'Fungsi private.has_any_role(text[]) belum tersedia.';
  end if;
  if to_regprocedure('public.set_updated_at()') is null then
    raise exception 'Fungsi public.set_updated_at() belum tersedia.';
  end if;
  if to_regclass('storage.objects') is null or to_regclass('storage.buckets') is null then
    raise exception 'Supabase Storage belum tersedia atau belum aktif.';
  end if;
end;
$$;

create table if not exists public.cash_transactions (
  id uuid primary key default gen_random_uuid(),
  transaction_date date not null,
  transaction_type text not null check (transaction_type in ('income', 'expense')),
  category text not null check (length(trim(category)) between 2 and 80),
  counterparty text check (counterparty is null or length(counterparty) <= 160),
  description text not null default '' check (length(description) <= 1000),
  amount bigint not null check (amount between 1 and 9007199254740991),
  status text not null default 'posted' check (status in ('posted', 'voided')),
  void_reason text,
  voided_by uuid references auth.users(id) on delete set null,
  voided_at timestamptz,
  receipt_path text unique,
  receipt_name text,
  receipt_mime text,
  receipt_size bigint check (receipt_size is null or receipt_size between 1 and 20971520),
  created_by uuid not null references auth.users(id) on delete restrict default auth.uid(),
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cash_transactions_receipt_metadata_complete check (
    (receipt_path is null and receipt_name is null and receipt_mime is null and receipt_size is null)
    or
    (receipt_path is not null and receipt_name is not null and receipt_mime is not null and receipt_size is not null)
  ),
  constraint cash_transactions_void_metadata_complete check (
    (status = 'posted' and void_reason is null and voided_by is null and voided_at is null)
    or
    (status = 'voided' and length(trim(coalesce(void_reason, ''))) >= 8 and voided_by is not null and voided_at is not null)
  )
);

create index if not exists cash_transactions_date_idx
  on public.cash_transactions (transaction_date desc, created_at desc);
create index if not exists cash_transactions_type_date_idx
  on public.cash_transactions (transaction_type, transaction_date desc);
create index if not exists cash_transactions_status_date_idx
  on public.cash_transactions (status, transaction_date desc);
create index if not exists cash_transactions_created_by_idx
  on public.cash_transactions (created_by);

alter table public.cash_transactions enable row level security;
revoke all on table public.cash_transactions from anon, authenticated;
grant select, insert, update on table public.cash_transactions to authenticated;

drop policy if exists "Admin bendahara membaca buku kas" on public.cash_transactions;
drop policy if exists "Admin bendahara menambah transaksi kas sendiri" on public.cash_transactions;
drop policy if exists "Admin bendahara mengubah transaksi kas sesuai kewenangan" on public.cash_transactions;

create policy "Admin bendahara membaca buku kas"
on public.cash_transactions for select to authenticated
using ((select private.has_any_role(array['admin', 'treasurer'])));

create policy "Admin bendahara menambah transaksi kas sendiri"
on public.cash_transactions for insert to authenticated
with check (
  (select private.has_any_role(array['admin', 'treasurer']))
  and created_by = (select auth.uid())
  and status = 'posted'
);

create policy "Admin bendahara mengubah transaksi kas sesuai kewenangan"
on public.cash_transactions for update to authenticated
using (
  (select private.has_any_role(array['admin']))
  or (
    (select private.has_any_role(array['treasurer']))
    and created_by = (select auth.uid())
    and status = 'posted'
  )
)
with check (
  (select private.has_any_role(array['admin']))
  or (
    (select private.has_any_role(array['treasurer']))
    and created_by = (select auth.uid())
  )
);

-- Log audit hanya dapat dibaca Admin dan Bendahara.
create table if not exists public.cash_transaction_audit (
  id bigint generated always as identity primary key,
  transaction_id uuid not null references public.cash_transactions(id) on delete restrict,
  action text not null check (action in ('INSERT', 'UPDATE', 'VOID')),
  actor_user_id uuid references auth.users(id) on delete set null,
  before_data jsonb,
  after_data jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists cash_transaction_audit_transaction_idx
  on public.cash_transaction_audit (transaction_id, created_at desc);

alter table public.cash_transaction_audit enable row level security;
revoke all on table public.cash_transaction_audit from anon, authenticated;
grant select on table public.cash_transaction_audit to authenticated;

drop policy if exists "Admin bendahara membaca audit buku kas" on public.cash_transaction_audit;
create policy "Admin bendahara membaca audit buku kas"
on public.cash_transaction_audit for select to authenticated
using ((select private.has_any_role(array['admin', 'treasurer'])));

-- Lindungi identitas transaksi, larang pembatalan oleh Bendahara, dan jadikan bukti arsip immutable.
create or replace function public.guard_cash_transaction()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'posted' then
      raise exception 'Transaksi baru harus berstatus posted.';
    end if;
    new.created_by := (select auth.uid());
    new.updated_by := null;
    new.void_reason := null;
    new.voided_by := null;
    new.voided_at := null;
    if new.receipt_path is not null then
      if split_part(new.receipt_path, '/', 1) <> (select auth.uid())::text
         or split_part(new.receipt_path, '/', 2) <> new.id::text then
        raise exception 'Jalur bukti transaksi tidak sesuai dengan pengguna dan transaksi.';
      end if;
    end if;
    return new;
  end if;

  if old.status = 'voided' then
    raise exception 'Transaksi yang sudah dibatalkan tidak dapat diubah kembali.';
  end if;

  if new.id is distinct from old.id
     or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at then
    raise exception 'Identitas transaksi, pembuat, dan waktu pencatatan tidak dapat diubah.';
  end if;

  if row(new.receipt_path, new.receipt_name, new.receipt_mime, new.receipt_size)
     is distinct from row(old.receipt_path, old.receipt_name, old.receipt_mime, old.receipt_size) then
    if old.receipt_path is not null then
      raise exception 'Bukti transaksi yang sudah terpasang tidak dapat diganti atau dihapus.';
    end if;
    if new.receipt_path is not null then
      if split_part(new.receipt_path, '/', 1) <> (select auth.uid())::text
         or split_part(new.receipt_path, '/', 2) <> new.id::text then
        raise exception 'Jalur bukti transaksi tidak sesuai dengan pengguna dan transaksi.';
      end if;
    end if;
  end if;

  if new.status = 'voided' then
    if not (select private.has_any_role(array['admin'])) then
      raise exception 'Hanya Admin yang dapat membatalkan transaksi.';
    end if;
    if length(trim(coalesce(new.void_reason, ''))) < 8 then
      raise exception 'Alasan pembatalan minimal 8 karakter.';
    end if;
    new.voided_by := (select auth.uid());
    new.voided_at := now();
  else
    new.void_reason := null;
    new.voided_by := null;
    new.voided_at := null;
  end if;

  new.updated_by := (select auth.uid());
  return new;
end;
$$;
revoke all on function public.guard_cash_transaction() from public, anon, authenticated;

-- SECURITY DEFINER diperlukan agar audit tetap tercatat tanpa memberi hak INSERT ke browser.
create or replace function public.audit_cash_transaction()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.cash_transaction_audit
      (transaction_id, action, actor_user_id, before_data, after_data)
    values
      (new.id, 'INSERT', (select auth.uid()), null, to_jsonb(new));
    return new;
  end if;

  insert into public.cash_transaction_audit
    (transaction_id, action, actor_user_id, before_data, after_data)
  values (
    new.id,
    case when old.status = 'posted' and new.status = 'voided' then 'VOID' else 'UPDATE' end,
    (select auth.uid()),
    to_jsonb(old),
    to_jsonb(new)
  );
  return new;
end;
$$;
revoke all on function public.audit_cash_transaction() from public, anon, authenticated;

drop trigger if exists cash_transactions_guard on public.cash_transactions;
create trigger cash_transactions_guard
before insert or update on public.cash_transactions
for each row execute function public.guard_cash_transaction();

drop trigger if exists cash_transactions_audit on public.cash_transactions;
create trigger cash_transactions_audit
after insert or update on public.cash_transactions
for each row execute function public.audit_cash_transaction();

drop trigger if exists cash_transactions_set_updated_at on public.cash_transactions;
create trigger cash_transactions_set_updated_at
before update on public.cash_transactions
for each row execute function public.set_updated_at();

-- Bukti kas dibatasi PDF dan gambar. Bucket tetap privat.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'cash-transaction-receipts',
  'cash-transaction-receipts',
  false,
  20971520,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = 20971520,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Admin bendahara membaca bukti kas" on storage.objects;
drop policy if exists "Admin bendahara mengunggah bukti kas miliknya" on storage.objects;
drop policy if exists "Admin bendahara menghapus bukti kas belum terhubung" on storage.objects;

create policy "Admin bendahara membaca bukti kas"
on storage.objects for select to authenticated
using (
  bucket_id = 'cash-transaction-receipts'
  and (select private.has_any_role(array['admin', 'treasurer']))
);

create policy "Admin bendahara mengunggah bukti kas miliknya"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'cash-transaction-receipts'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and (select private.has_any_role(array['admin', 'treasurer']))
);

-- File yang sudah terhubung ke transaksi tidak dapat dihapus lewat API aplikasi.
-- Admin dapat membersihkan orphan dari semua folder; Bendahara hanya orphan miliknya.
create policy "Admin bendahara menghapus bukti kas belum terhubung"
on storage.objects for delete to authenticated
using (
  bucket_id = 'cash-transaction-receipts'
  and (select private.has_any_role(array['admin', 'treasurer']))
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or (select private.has_any_role(array['admin']))
  )
  and not exists (
    select 1
    from public.cash_transactions tx
    where tx.receipt_path = storage.objects.name
  )
);

commit;
