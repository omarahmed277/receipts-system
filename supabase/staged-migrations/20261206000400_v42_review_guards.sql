
begin;

create table receipt_private.report_approvals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  obligation_id uuid not null,
  report_revision integer not null,
  review_id uuid not null references receipt_private.financial_reviews(id),
  actor_id uuid not null,
  operation_id uuid not null,
  approved_at timestamptz not null default clock_timestamp(),
  unique (organization_id,operation_id),
  unique (organization_id,obligation_id,report_revision),
  foreign key (organization_id,obligation_id,report_revision)
    references receipt_private.report_revisions(organization_id,obligation_id,revision),
  foreign key (organization_id,actor_id) references public.profiles(organization_id,id)
);
alter table receipt_private.report_approvals enable row level security;
revoke all on receipt_private.report_approvals from public,anon,authenticated;
create trigger immutable_history before update or delete on receipt_private.report_approvals
for each row execute function receipt_private.reject_history_change();

create function receipt_private.review_cash(p_settlement uuid,p_operation uuid,p_decision text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare a public.profiles; prior receipt_private.cash_review_events; result uuid;
begin
  perform receipt_private.lock_mutations();
  a:=receipt_private.require_actor();
  if a.role<>'ACCOUNTANT' then raise exception 'Accountant required' using errcode='42501'; end if;
  select * into prior from receipt_private.cash_review_events where organization_id=a.organization_id and operation_id=p_operation;
  if prior.id is not null then
    if (prior.settlement_id,prior.reviewer_id,prior.decision) is distinct from (p_settlement,a.id,p_decision) then
      raise exception 'Operation payload differs' using errcode='22023';
    end if;
    return prior.id;
  end if;
  if not exists (
    select 1 from receipt_private.cash_settlements cash
    join lateral (select r.submission_id from receipt_private.report_revisions r where
      (r.organization_id,r.obligation_id)=(cash.organization_id,cash.obligation_id)
      order by r.revision desc limit 1) r on true
    join public.submissions s on (s.organization_id,s.id)=(cash.organization_id,r.submission_id)
    where cash.organization_id=a.organization_id and cash.id=p_settlement and s.state='SUBMITTED'
  ) then raise exception 'Settlement unavailable for review' using errcode='55000'; end if;
  insert into receipt_private.cash_review_events(organization_id,settlement_id,reviewer_id,decision,operation_id)
    values(a.organization_id,p_settlement,a.id,p_decision,p_operation) returning id into result;
  return result;
end $$;

create function receipt_private.review_report(p_obligation uuid,p_revision integer,p_operation uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare a public.profiles; evidence jsonb; prior receipt_private.financial_reviews; result uuid;
begin
  perform receipt_private.lock_mutations();
  a:=receipt_private.require_actor();
  if a.role<>'ACCOUNTANT' then raise exception 'Accountant required' using errcode='42501'; end if;
  select * into prior from receipt_private.financial_reviews where organization_id=a.organization_id and operation_id=p_operation;
  if prior.id is not null then
    if (prior.obligation_id,prior.report_revision,prior.reviewer_id) is distinct from (p_obligation,p_revision,a.id) then
      raise exception 'Operation payload differs' using errcode='22023';
    end if;
    return prior.id;
  end if;
  evidence:=receipt_private.report_evidence(a.organization_id,p_obligation);
  if (evidence->>'report_revision')::integer is distinct from p_revision or not exists(
    select 1 from public.submissions s where s.organization_id=a.organization_id
      and s.id=(evidence->>'submission_id')::uuid and s.state='SUBMITTED'
  ) or coalesce(jsonb_array_length(evidence->'items'),0)=0 then
    raise exception 'Submitted revision unavailable' using errcode='55000';
  end if;
  insert into receipt_private.financial_reviews(organization_id,obligation_id,report_revision,reviewer_id,validated_evidence,operation_id)
    values(a.organization_id,p_obligation,p_revision,a.id,evidence,p_operation) returning id into result;
  return result;
end $$;

create function receipt_private.approve_report(p_obligation uuid,p_revision integer,p_review uuid,p_operation uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare a public.profiles; evidence jsonb; prior receipt_private.report_approvals; result uuid;
begin
  perform receipt_private.lock_mutations();
  a:=receipt_private.require_actor();
  if a.role<>'ADMIN' then raise exception 'Admin required' using errcode='42501'; end if;
  select * into prior from receipt_private.report_approvals where organization_id=a.organization_id and operation_id=p_operation;
  if prior.id is not null then
    if (prior.obligation_id,prior.report_revision,prior.actor_id,prior.review_id) is distinct from (p_obligation,p_revision,a.id,p_review) then
      raise exception 'Operation payload differs' using errcode='22023';
    end if;
    return prior.id;
  end if;
  evidence:=receipt_private.report_evidence(a.organization_id,p_obligation);
  if (evidence->>'report_revision')::integer is distinct from p_revision or not exists(
    select 1 from public.submissions s where s.organization_id=a.organization_id
      and s.id=(evidence->>'submission_id')::uuid and s.state='SUBMITTED'
  ) or coalesce(jsonb_array_length(evidence->'items'),0)=0 then
    raise exception 'Submitted revision unavailable' using errcode='55000';
  end if;
  if not exists (
    select 1 from receipt_private.financial_reviews r
    where r.organization_id=a.organization_id and r.obligation_id=p_obligation and r.report_revision=p_revision
      and r.id=p_review and r.validated_evidence=evidence
  ) then raise exception 'Current Accountant review required' using errcode='55000'; end if;
  if (evidence->>'blocking_discrepancies')::integer<>0 or (evidence->>'missing_commissions')::integer<>0 or (evidence->>'missing_physical_returns')::integer<>0
     or (evidence->>'unconfirmed_settlements')::integer<>0
     or (evidence->>'confirmed_cash')::numeric<>(evidence->>'gross')::numeric-(evidence->>'commission')::numeric then
    raise exception 'Financial or physical prerequisites incomplete' using errcode='55000';
  end if;
  insert into receipt_private.report_approvals(organization_id,obligation_id,report_revision,review_id,actor_id,operation_id)
    values(a.organization_id,p_obligation,p_revision,p_review,a.id,p_operation) returning id into result;
  update public.submissions set state='APPROVED' where organization_id=a.organization_id and id=(evidence->>'submission_id')::uuid;
  return result;
end $$;

create function receipt_private.batch_closure_blockers(p_org uuid,p_batch uuid) returns text[]
language sql stable set search_path = '' as $$
  select array_remove(array[
    case when not exists(select 1 from public.receipts where organization_id=p_org and batch_id=p_batch)
      then 'NO_RECEIPTS' end,
    case when exists (
      select 1 from public.receipts r left join public.collection_entries e on (e.organization_id,e.receipt_id)=(r.organization_id,r.id)
      where r.organization_id=p_org and r.batch_id=p_batch and
        (e.outcome is null or upper(btrim(e.outcome)) not in ('COLLECTED','CANCELLED','RETURNED'))
    ) then 'UNRESOLVED_RECEIPTS' end,
    case when exists (
      select 1 from public.receipts r
      where r.organization_id=p_org and r.batch_id=p_batch and not exists (
        select 1 from receipt_private.submission_claims c
        join public.submission_items i on (i.organization_id,i.receipt_id,i.id)=(c.organization_id,c.receipt_id,c.item_id)
        join receipt_private.report_revisions rv on (rv.organization_id,rv.submission_id)=(i.organization_id,i.submission_id)
        join public.submissions s on (s.organization_id,s.id)=(rv.organization_id,rv.submission_id)
        join receipt_private.report_approvals a on (a.organization_id,a.obligation_id,a.report_revision)=(rv.organization_id,rv.obligation_id,rv.revision)
        join receipt_private.financial_reviews f on f.id=a.review_id
        where (c.organization_id,c.receipt_id)=(r.organization_id,r.id) and s.state='APPROVED'
          and rv.revision=(select max(latest.revision) from receipt_private.report_revisions latest
            where (latest.organization_id,latest.obligation_id)=(rv.organization_id,rv.obligation_id))
          and f.validated_evidence=receipt_private.report_evidence(rv.organization_id,rv.obligation_id)
      )
    ) then 'CURRENT_APPROVED_REPORTS_REQUIRED' end,
    case when exists(
      select 1 from receipt_private.report_obligations o
      join lateral (select r.submission_id from receipt_private.report_revisions r
        where (r.organization_id,r.obligation_id)=(o.organization_id,o.id) order by r.revision desc limit 1) r on true
      join public.submissions s on (s.organization_id,s.id)=(o.organization_id,r.submission_id)
      where o.organization_id=p_org and o.batch_id=p_batch and s.state<>'APPROVED'
    ) then 'OPEN_REPORTS' end
  ],null)
$$;

revoke execute on function receipt_private.review_cash(uuid,uuid,text),
  receipt_private.review_report(uuid,integer,uuid),receipt_private.approve_report(uuid,integer,uuid,uuid),
  receipt_private.batch_closure_blockers(uuid,uuid) from public,anon,authenticated;
commit;
