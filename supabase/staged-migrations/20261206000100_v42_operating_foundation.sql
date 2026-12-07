
-- Staged outside the Supabase CLI migration path until live Phase 1 verification.
begin;

-- Match exact stored identifiers. Stop on existing collisions so an operator can
-- reconcile them without renumbering, dropping history, or guessing normalization.
create unique index receipts_permanent_original_number on public.receipts (original_number collate "C");

create function receipt_private.preserve_official_number() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Official receipt history cannot be deleted' using errcode='55000';
  end if;
  if (old.original_number collate "C") is distinct from (new.original_number collate "C") then
    raise exception 'Official numbers are permanently reserved' using errcode='55000';
  end if;
  return new;
end $$;
create trigger preserve_official_number before update of original_number or delete on public.receipts
for each row execute function receipt_private.preserve_official_number();

create table receipt_private.batch_period_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  batch_id uuid not null,
  revision integer not null check (revision > 0),
  starts_on date not null,
  deadline_on date not null check (deadline_on >= starts_on),
  actor_id uuid not null,
  reason text not null check (length(btrim(reason)) > 0),
  operation_id uuid not null,
  recorded_at timestamptz not null default clock_timestamp(),
  unique (organization_id,batch_id,revision),
  unique (organization_id,operation_id),
  foreign key (organization_id,batch_id) references public.batches(organization_id,id),
  foreign key (organization_id,actor_id) references public.profiles(organization_id,id)
);

create table receipt_private.collection_attempts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  batch_id uuid not null,
  receipt_id uuid not null,
  assignment_id uuid not null,
  actor_id uuid not null,
  collector_id uuid not null,
  outcome text not null check (outcome in ('PENDING','COLLECTED','UNCOLLECTED','DEFERRED','CANCELLED','RETURNED')),
  attempted_on date not null,
  next_attempt_on date check (next_attempt_on >= attempted_on),
  entry_revision integer not null check (entry_revision > 0),
  notes text,
  operation_id uuid not null,
  recorded_at timestamptz not null default clock_timestamp(),
  unique (organization_id,operation_id),
  unique (organization_id,receipt_id,entry_revision),
  foreign key (organization_id,batch_id,receipt_id,assignment_id)
    references public.receipt_assignments(organization_id,batch_id,receipt_id,id),
  foreign key (organization_id,actor_id) references public.profiles(organization_id,id),
  foreign key (organization_id,collector_id) references public.collectors(organization_id,id)
);

create table receipt_private.custody_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  receipt_id uuid not null,
  previous_id uuid,
  sequence integer not null check (sequence > 0),
  kind text not null check (kind in ('ISSUED','HANDOVER','DELEGATED','RETURN_RECORDED','ORGANIZATION_RECEIVED')),
  holder_profile_id uuid,
  holder_collector_id uuid,
  actor_id uuid not null,
  receiving_profile_id uuid,
  event_on date not null,
  notes text,
  operation_id uuid not null,
  recorded_at timestamptz not null default clock_timestamp(),
  check (num_nonnulls(holder_profile_id,holder_collector_id) <= 1),
  check ((sequence = 1) = (previous_id is null)),
  check (kind <> 'ORGANIZATION_RECEIVED' or
    (receiving_profile_id is not null and num_nonnulls(holder_profile_id,holder_collector_id)=0)),
  unique (organization_id,receipt_id,id),
  unique (organization_id,receipt_id,sequence),
  unique (organization_id,receipt_id,previous_id),
  unique (organization_id,operation_id),
  foreign key (organization_id,receipt_id) references public.receipts(organization_id,id),
  foreign key (organization_id,receipt_id,previous_id) references receipt_private.custody_events(organization_id,receipt_id,id),
  foreign key (organization_id,holder_profile_id) references public.profiles(organization_id,id),
  foreign key (organization_id,holder_collector_id) references public.collectors(organization_id,id),
  foreign key (organization_id,actor_id) references public.profiles(organization_id,id),
  foreign key (organization_id,receiving_profile_id) references public.profiles(organization_id,id)
);

create table receipt_private.report_obligations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  batch_id uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  unique (organization_id,id),
  unique (organization_id,batch_id,id),
  foreign key (organization_id,batch_id) references public.batches(organization_id,id)
);

create table receipt_private.report_revisions (
  organization_id uuid not null,
  batch_id uuid not null,
  obligation_id uuid not null,
  revision integer not null check (revision > 0),
  submission_id uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  primary key (organization_id,obligation_id,revision),
  unique (organization_id,submission_id),
  foreign key (organization_id,batch_id,obligation_id)
    references receipt_private.report_obligations(organization_id,batch_id,id),
  foreign key (organization_id,batch_id,submission_id)
    references public.submissions(organization_id,batch_id,id)
);

create table receipt_private.cash_settlements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  obligation_id uuid not null,
  payer_name text not null check (length(btrim(payer_name)) > 0),
  responsible_profile_id uuid not null,
  amount numeric not null check (amount > 0 and amount < 'Infinity'::numeric),
  received_on date not null,
  receiver_id uuid not null,
  actor_id uuid not null,
  reference text,
  notes text,
  operation_id uuid not null,
  recorded_at timestamptz not null default clock_timestamp(),
  unique (organization_id,id),
  unique (organization_id,operation_id),
  foreign key (organization_id,obligation_id) references receipt_private.report_obligations(organization_id,id),
  foreign key (organization_id,responsible_profile_id) references public.profiles(organization_id,id),
  foreign key (organization_id,receiver_id) references public.profiles(organization_id,id),
  foreign key (organization_id,actor_id) references public.profiles(organization_id,id)
);
create index cash_settlements_by_obligation on receipt_private.cash_settlements(organization_id,obligation_id);

create table receipt_private.cash_review_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  settlement_id uuid not null,
  reviewer_id uuid not null,
  decision text not null check (decision in ('CONFIRMED','DISPUTED')),
  operation_id uuid not null,
  reviewed_at timestamptz not null default clock_timestamp(),
  unique (organization_id,operation_id),
  foreign key (organization_id,settlement_id) references receipt_private.cash_settlements(organization_id,id),
  foreign key (organization_id,reviewer_id) references public.profiles(organization_id,id)
);
create index cash_review_by_settlement on receipt_private.cash_review_events(organization_id,settlement_id,reviewed_at);

do $$
declare relation regclass;
begin
  foreach relation in array array[
    'receipt_private.batch_period_events','receipt_private.collection_attempts','receipt_private.custody_events',
    'receipt_private.report_obligations','receipt_private.report_revisions','receipt_private.cash_settlements',
    'receipt_private.cash_review_events'
  ]::regclass[]
  loop
    execute format('alter table %s enable row level security',relation);
    execute format('revoke all on table %s from public, anon, authenticated',relation);
    execute format('create trigger immutable_history before update or delete on %s for each row execute function receipt_private.reject_history_change()',relation);
  end loop;
end $$;
revoke execute on function receipt_private.preserve_official_number() from public,anon,authenticated;

-- Phase 1 used free-form outcomes. Recognize existing case variants at the
-- boundary without rewriting historical entries or already frozen snapshots.
create or replace function receipt_private.capture_submission_item() returns trigger
language plpgsql set search_path = '' as $$
declare entry public.collection_entries; official public.receipts; terminal_outcome text;
begin
  select * into entry from public.collection_entries
    where (organization_id,batch_id,receipt_id,id)=(new.organization_id,new.batch_id,new.receipt_id,new.collection_entry_id)
    for update;
  if entry.id is null or entry.revision is distinct from new.entry_revision then
    raise exception 'Stale or mismatched collection revision' using errcode='40001';
  end if;
  terminal_outcome := upper(btrim(entry.outcome));
  if terminal_outcome is null or terminal_outcome not in ('COLLECTED','CANCELLED','RETURNED')
    or (terminal_outcome='COLLECTED' and (entry.reported_amount is null or entry.reported_amount<=0))
    or (terminal_outcome in ('CANCELLED','RETURNED') and coalesce(entry.reported_amount,0)<>0) then
    raise exception 'Receipt outcome or amount is ineligible for submission' using errcode='22023';
  end if;
  if not exists(select 1 from public.submissions s where (s.organization_id,s.batch_id,s.id)=(new.organization_id,new.batch_id,new.submission_id)
    and s.state='SUBMITTED') then raise exception 'Submission unavailable' using errcode='55000'; end if;
  select * into strict official from public.receipts where organization_id=new.organization_id and id=new.receipt_id for share;
  if terminal_outcome='COLLECTED' and official.expected_amount is distinct from entry.reported_amount then
    raise exception 'Reported full collection differs from official amount' using errcode='22023';
  end if;
  new.official_number:=official.original_number;
  new.snapshot:=jsonb_build_object(
    'official_revision',official.revision,'expected_amount',official.expected_amount::text,
    'reported_number',entry.reported_number,'outcome',terminal_outcome,'reported_amount',entry.reported_amount::text,
    'commission_method',entry.commission_method,'commission_input',entry.commission_input::text,
    'collector_id',entry.collector_id,'reporting_actor_id',entry.recorded_by,'notes',entry.notes);
  return new;
end $$;
commit;
