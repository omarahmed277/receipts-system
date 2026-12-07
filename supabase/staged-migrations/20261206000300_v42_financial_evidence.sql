
begin;

create table receipt_private.commission_rules (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  collector_id uuid not null,
  receipt_id uuid,
  version integer not null check (version > 0),
  method text not null check (method in ('PERCENTAGE','FIXED_AMOUNT','MANUAL_AMOUNT')),
  basis text check (basis in ('GROSS','OFFICIAL_EXPECTED')),
  input numeric not null check (input >= 0 and input < 'Infinity'::numeric),
  actor_id uuid not null,
  recorded_at timestamptz not null default clock_timestamp(),
  check ((method='PERCENTAGE')=(basis is not null)),
  check (method<>'PERCENTAGE' or input<=100),
  unique (organization_id,id),
  unique nulls not distinct (organization_id,collector_id,receipt_id,version),
  foreign key (organization_id,collector_id) references public.collectors(organization_id,id),
  foreign key (organization_id,receipt_id) references public.receipts(organization_id,id),
  foreign key (organization_id,actor_id) references public.profiles(organization_id,id)
);

create table receipt_private.commission_evidence (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  receipt_id uuid not null,
  item_id uuid not null,
  version integer not null check (version > 0),
  rule_id uuid,
  basis_amount numeric,
  calculated numeric not null check (calculated>=0 and calculated<'Infinity'::numeric),
  rounded numeric generated always as (round(calculated,0)) stored,
  override_amount numeric check (override_amount>=0 and override_amount<'Infinity'::numeric),
  override_actor_id uuid,
  override_reason text,
  authorized numeric generated always as (round(coalesce(override_amount,calculated),0)) stored,
  recorded_at timestamptz not null default clock_timestamp(),
  check ((override_amount is null and override_actor_id is null and override_reason is null)
      or (override_amount is not null and override_actor_id is not null and nullif(btrim(override_reason),'') is not null)),
  unique (organization_id,item_id,version),
  foreign key (organization_id,receipt_id,item_id) references public.submission_items(organization_id,receipt_id,id),
  foreign key (organization_id,rule_id) references receipt_private.commission_rules(organization_id,id),
  foreign key (organization_id,override_actor_id) references public.profiles(organization_id,id)
);

create table receipt_private.financial_reviews (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  obligation_id uuid not null,
  report_revision integer not null,
  reviewer_id uuid not null,
  validated_evidence jsonb not null check (jsonb_typeof(validated_evidence)='object'),
  operation_id uuid not null,
  reviewed_at timestamptz not null default clock_timestamp(),
  unique (organization_id,operation_id),
  foreign key (organization_id,obligation_id,report_revision)
    references receipt_private.report_revisions(organization_id,obligation_id,revision),
  foreign key (organization_id,reviewer_id) references public.profiles(organization_id,id)
);
create index reviews_by_revision on receipt_private.financial_reviews(organization_id,obligation_id,report_revision,reviewed_at);

create table receipt_private.batch_closure_events (
  organization_id uuid not null,
  batch_id uuid not null,
  operation_id uuid not null,
  state text not null check (state in ('CLOSED','REOPENED')),
  actor_id uuid not null,
  reason text not null check (nullif(btrim(reason),'') is not null),
  recorded_at timestamptz not null default clock_timestamp(),
  primary key (organization_id,operation_id),
  foreign key (organization_id,batch_id) references public.batches(organization_id,id),
  foreign key (organization_id,actor_id) references public.profiles(organization_id,id)
);
create index closure_events_by_batch on receipt_private.batch_closure_events(organization_id,batch_id,recorded_at);

do $$
declare relation regclass;
begin
  foreach relation in array array[
    'receipt_private.commission_rules','receipt_private.commission_evidence',
    'receipt_private.financial_reviews','receipt_private.batch_closure_events'
  ]::regclass[]
  loop
    execute format('alter table %s enable row level security',relation);
    execute format('revoke all on table %s from public, anon, authenticated',relation);
    execute format('create trigger immutable_history before update or delete on %s for each row execute function receipt_private.reject_history_change()',relation);
  end loop;
end $$;

-- Private evidence projection designed for a future transactional reviewer/approver.
-- The input scope is supplied by that server operation after authorization.
create function receipt_private.report_evidence(p_org uuid,p_obligation uuid) returns jsonb
language sql stable set search_path = '' as $$
  with current_report as (
    select r.* from receipt_private.report_revisions r
    where r.organization_id=p_org and r.obligation_id=p_obligation
    order by r.revision desc limit 1
  ), lines as (
    select i.id, i.snapshot->>'outcome' as outcome, c.id as commission_id,
      case when i.snapshot->>'outcome'='COLLECTED' then (i.snapshot->>'reported_amount')::numeric else 0 end as gross,
      coalesce(c.authorized,0) as commission,
      custody.id as custody_id, custody.kind as custody_kind,
      (official.revision is distinct from (i.snapshot->>'official_revision')::integer
        or (i.snapshot->>'reported_number' is not null and i.snapshot->>'reported_number'<>i.official_number)
        or (i.snapshot->>'outcome'='COLLECTED' and coalesce(c.authorized,0)>(i.snapshot->>'reported_amount')::numeric)
        or (i.snapshot->>'outcome'<>'COLLECTED' and coalesce(c.authorized,0)<>0)) as blocking
    from current_report r
    join public.submission_items i on (i.organization_id,i.submission_id)=(r.organization_id,r.submission_id)
    join public.receipts official on (official.organization_id,official.id)=(i.organization_id,i.receipt_id)
    left join lateral (
      select c.id,c.authorized from receipt_private.commission_evidence c
      where c.organization_id=i.organization_id and c.item_id=i.id order by c.version desc limit 1
    ) c on true
    left join lateral (
      select e.id,e.kind from receipt_private.custody_events e
      where e.organization_id=i.organization_id and e.receipt_id=i.receipt_id order by e.sequence desc limit 1
    ) custody on true
  ), payments as (
    select s.id,s.amount,c.id as review_id,c.decision
    from receipt_private.cash_settlements s
    left join lateral (
      select c.id,c.decision from receipt_private.cash_review_events c
      where c.organization_id=s.organization_id and c.settlement_id=s.id order by c.reviewed_at desc,c.id desc limit 1
    ) c on true
    where s.organization_id=p_org and s.obligation_id=p_obligation
  )
  select jsonb_build_object(
    'report_revision',r.revision, 'submission_id',r.submission_id,
    'items',coalesce((select jsonb_agg(jsonb_build_object('id',id,'commission_id',commission_id,'custody_id',custody_id) order by id) from lines),'[]'::jsonb),
    'settlements',coalesce((select jsonb_agg(jsonb_build_object('id',id,'review_id',review_id) order by id) from payments),'[]'::jsonb),
    'gross',(select coalesce(sum(gross),0)::text from lines),
    'commission',(select coalesce(sum(commission),0)::text from lines),
    'confirmed_cash',(select coalesce(sum(amount) filter(where decision='CONFIRMED'),0)::text from payments),
    'blocking_discrepancies',(select count(*) from lines where blocking),
    'missing_commissions',(select count(*) from lines where outcome='COLLECTED' and commission_id is null),
    'missing_physical_returns',(select count(*) from lines where outcome in ('CANCELLED','RETURNED') and custody_kind is distinct from 'ORGANIZATION_RECEIVED'),
    'unconfirmed_settlements',(select count(*) from payments where decision is distinct from 'CONFIRMED')
  ) from current_report r
$$;

revoke execute on function receipt_private.report_evidence(uuid,uuid) from public,anon,authenticated;
commit;
