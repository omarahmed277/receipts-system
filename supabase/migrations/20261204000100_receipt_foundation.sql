
begin;

create schema receipt_private;
revoke all on schema receipt_private from public, anon, authenticated;
set local search_path = public, pg_catalog;

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  singleton boolean not null default true unique check (singleton),
  name text not null check (length(btrim(name)) > 0),
  currency text not null default 'EGP' check (currency = 'EGP'),
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete restrict,
  organization_id uuid not null references public.organizations(id),
  display_name text not null check (length(btrim(display_name)) > 0),
  role text not null check (role in ('ADMIN','EMPLOYEE','ACCOUNTANT','SUPERVISOR','COLLECTOR')),
  enabled boolean not null default false,
  created_at timestamptz not null default now(),
  unique (organization_id, id)
);

create table public.employee_capabilities (
  organization_id uuid not null,
  profile_id uuid not null,
  capability text not null check (capability in ('progress.read','assignment.manage')),
  created_at timestamptz not null default now(),
  primary key (organization_id, profile_id, capability),
  foreign key (organization_id, profile_id) references public.profiles (organization_id, id)
);

create table public.collectors (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  profile_id uuid,
  display_name text not null check (length(btrim(display_name)) > 0),
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, profile_id),
  foreign key (organization_id, profile_id) references public.profiles (organization_id, id)
);

create table public.collector_supervisors (
  organization_id uuid not null,
  supervisor_id uuid not null,
  collector_id uuid not null,
  granted_at timestamptz not null default now(),
  revoked_at timestamptz check (revoked_at >= granted_at),
  primary key (organization_id, supervisor_id, collector_id),
  foreign key (organization_id, supervisor_id) references public.profiles (organization_id, id),
  foreign key (organization_id, collector_id) references public.collectors (organization_id, id)
);
create index supervisor_scope_by_collector on public.collector_supervisors (organization_id, collector_id);

create table public.batches (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  label text not null check (length(btrim(label)) > 0),
  created_at timestamptz not null default now(),
  unique (organization_id, id)
);

create table public.receipts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  batch_id uuid not null,
  original_number text not null check (length(btrim(original_number)) > 0),
  expected_amount numeric check (expected_amount::text not in ('NaN','Infinity','-Infinity')),
  donation_purpose text,
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, batch_id, id),
  foreign key (organization_id, batch_id) references public.batches (organization_id, id)
);
create index receipts_by_batch_number on public.receipts (organization_id, batch_id, original_number);

-- Batch assignment fans out into this same receipt-ownership table atomically.
create table public.receipt_assignments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  batch_id uuid not null,
  receipt_id uuid not null,
  group_id uuid not null,
  scope text not null check (scope in ('RECEIPT','BATCH')),
  mode text not null check (mode in ('DIRECT','SUPERVISOR')),
  reporter_id uuid not null,
  collector_id uuid,
  assigned_by uuid not null,
  assigned_at timestamptz not null default now(),
  revoked_at timestamptz check (revoked_at >= assigned_at),
  revoked_by uuid,
  revision integer not null default 1 check (revision > 0),
  check (mode = 'SUPERVISOR' or collector_id is not null),
  check ((revoked_at is null) = (revoked_by is null)),
  unique (organization_id, batch_id, receipt_id, id),
  foreign key (organization_id,batch_id,receipt_id) references public.receipts (organization_id,batch_id,id),
  foreign key (organization_id,reporter_id) references public.profiles (organization_id,id),
  foreign key (organization_id,collector_id) references public.collectors (organization_id,id),
  foreign key (organization_id,assigned_by) references public.profiles (organization_id,id),
  foreign key (organization_id,revoked_by) references public.profiles (organization_id,id)
);
create unique index receipt_one_active_assignment on public.receipt_assignments (organization_id,receipt_id) where revoked_at is null;
create index assignments_by_reporter on public.receipt_assignments (organization_id,reporter_id,batch_id) where revoked_at is null;
create index assignments_by_collector on public.receipt_assignments (organization_id,collector_id) where revoked_at is null;
create index assignments_by_group on public.receipt_assignments (organization_id,group_id);

create table public.collection_entries (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  batch_id uuid not null,
  receipt_id uuid not null,
  assignment_id uuid not null,
  collector_id uuid not null,
  recorded_by uuid not null,
  reported_number text,
  outcome text check (outcome is null or length(btrim(outcome)) between 1 and 80),
  reported_amount numeric check (reported_amount::text not in ('NaN','Infinity','-Infinity')),
  commission_method text check (commission_method in ('PERCENTAGE','FIXED_AMOUNT','MANUAL_AMOUNT')),
  commission_input numeric check (commission_input::text not in ('NaN','Infinity','-Infinity')),
  notes text,
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id,receipt_id),
  unique (organization_id,batch_id,receipt_id,id),
  foreign key (organization_id,batch_id,receipt_id,assignment_id) references public.receipt_assignments (organization_id,batch_id,receipt_id,id),
  foreign key (organization_id,collector_id) references public.collectors (organization_id,id),
  foreign key (organization_id,recorded_by) references public.profiles (organization_id,id)
);

create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  batch_id uuid not null,
  submitted_by uuid not null,
  operation_id uuid not null,
  state text not null default 'SUBMITTED' check (state in ('SUBMITTED','RETURNED','APPROVED')),
  submitted_at timestamptz not null default now(),
  unique (organization_id,operation_id),
  unique (organization_id,batch_id,id),
  foreign key (organization_id,batch_id) references public.batches (organization_id,id),
  foreign key (organization_id,submitted_by) references public.profiles (organization_id,id)
);
create index submissions_by_batch on public.submissions (organization_id,batch_id,submitted_at);

create table public.submission_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  batch_id uuid not null,
  submission_id uuid not null,
  receipt_id uuid not null,
  collection_entry_id uuid not null,
  entry_revision integer not null check (entry_revision > 0),
  official_number text not null,
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object' and snapshot <> '{}'::jsonb),
  created_at timestamptz not null default now(),
  unique (organization_id,submission_id,receipt_id),
  unique (organization_id,collection_entry_id,entry_revision),
  unique (organization_id,receipt_id,id),
  foreign key (organization_id,batch_id,submission_id) references public.submissions (organization_id,batch_id,id),
  foreign key (organization_id,batch_id,receipt_id,collection_entry_id)
    references public.collection_entries (organization_id,batch_id,receipt_id,id)
);

create table receipt_private.submission_claims (
  organization_id uuid not null,
  receipt_id uuid not null,
  item_id uuid not null unique,
  claimed_at timestamptz not null default now(),
  primary key (organization_id,receipt_id),
  foreign key (organization_id,receipt_id,item_id) references public.submission_items (organization_id,receipt_id,id)
);

create table receipt_private.audit_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  actor_id uuid,
  collector_id uuid,
  action text not null check (action in ('PROFILE_CREATED','ROLE_CHANGED','CAPABILITY_CHANGED','ACCOUNT_ENABLED','ACCOUNT_DISABLED','ASSIGNMENT_CREATED','ASSIGNMENT_DELEGATED','ASSIGNMENT_REVOKED','OFFICIAL_CORRECTED','COLLECTION_UPDATED')),
  target_id uuid not null,
  before_values jsonb,
  after_values jsonb,
  reason text,
  operation_id uuid,
  occurred_at timestamptz not null default now(),
  foreign key (organization_id,actor_id) references public.profiles (organization_id,id),
  foreign key (organization_id,collector_id) references public.collectors (organization_id,id)
);
create index audit_by_target on receipt_private.audit_logs (organization_id,target_id,occurred_at);

do $$
declare relation regclass;
begin
  foreach relation in array array[
    'public.organizations','public.profiles','public.employee_capabilities','public.collectors',
    'public.collector_supervisors','public.batches','public.receipts','public.receipt_assignments',
    'public.collection_entries','public.submissions','public.submission_items',
    'receipt_private.submission_claims','receipt_private.audit_logs'
  ]::regclass[]
  loop
    execute format('alter table %s enable row level security',relation);
    execute format('revoke all on table %s from public, anon, authenticated',relation);
  end loop;
end $$;

create function receipt_private.reject_history_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Immutable history' using errcode = '55000';
end $$;

create trigger immutable_snapshot before update or delete on public.submission_items
for each row execute function receipt_private.reject_history_change();
create trigger immutable_audit before update or delete on receipt_private.audit_logs
for each row execute function receipt_private.reject_history_change();

create function receipt_private.reject_locked_entry() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from receipt_private.submission_claims c
             where c.organization_id=old.organization_id and c.receipt_id=old.receipt_id) then
    raise exception 'Receipt has an active submission' using errcode='55000';
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
create trigger locked_collection_entry before update or delete on public.collection_entries
for each row execute function receipt_private.reject_locked_entry();

commit;
