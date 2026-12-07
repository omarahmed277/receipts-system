
-- Command definitions remain in a private schema without client execute grants.
begin;

alter table public.employee_capabilities drop constraint employee_capabilities_capability_check;
alter table public.employee_capabilities add constraint employee_capabilities_capability_check check
  (capability in ('progress.read','assignment.manage','cash_settlement.receive','physical_receipt.receive'));

create table receipt_private.submission_requests (
  organization_id uuid not null,
  operation_id uuid not null,
  actor_id uuid not null,
  batch_id uuid not null,
  selections jsonb not null,
  submission_id uuid not null,
  primary key (organization_id,operation_id),
  foreign key (organization_id,actor_id) references public.profiles(organization_id,id),
  foreign key (organization_id,batch_id,submission_id) references public.submissions(organization_id,batch_id,id)
);
alter table receipt_private.submission_requests enable row level security;
revoke all on receipt_private.submission_requests from public,anon,authenticated;
create trigger immutable_history before update or delete on receipt_private.submission_requests
for each row execute function receipt_private.reject_history_change();

create function receipt_private.submit_receipts(p_batch uuid,p_operation uuid,p_selections jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare a public.profiles; prior receipt_private.submission_requests; chosen record;
  e public.collection_entries; w public.receipt_assignments; report_id uuid; obligation uuid;
begin
  perform receipt_private.lock_mutations();
  a:=receipt_private.require_actor();
  if a.role not in ('COLLECTOR','SUPERVISOR') then raise exception 'Permission denied' using errcode='42501'; end if;
  if p_operation is null or jsonb_typeof(p_selections) is distinct from 'array' then
    raise exception 'Operation and receipt list required' using errcode='22023';
  end if;
  if jsonb_array_length(p_selections) not between 1 and 500 then
    raise exception 'Invalid receipt list length' using errcode='22023';
  end if;
  select * into prior from receipt_private.submission_requests where organization_id=a.organization_id and operation_id=p_operation;
  if prior.operation_id is not null then
    if prior.actor_id<>a.id then raise exception 'Permission denied' using errcode='42501'; end if;
    if prior.batch_id is distinct from p_batch or prior.selections is distinct from p_selections then
      raise exception 'Operation payload differs' using errcode='22023';
    end if;
    return prior.submission_id;
  end if;
  insert into public.submissions(organization_id,batch_id,submitted_by,operation_id)
    values(a.organization_id,p_batch,a.id,p_operation) returning id into report_id;
  for chosen in select s.receipt_id,s.entry_revision from jsonb_to_recordset(p_selections) s(receipt_id uuid,entry_revision integer)
      order by s.receipt_id
  loop
    select * into e from public.collection_entries where organization_id=a.organization_id and batch_id=p_batch
      and receipt_id=chosen.receipt_id for update;
    select * into w from public.receipt_assignments where id=e.assignment_id and organization_id=a.organization_id for update;
    if w.id is null or w.collector_id is distinct from e.collector_id or not receipt_private.field_access(a,w) then
      raise exception 'Receipt not in current scope' using errcode='42501';
    end if;
    insert into public.submission_items(organization_id,batch_id,submission_id,receipt_id,collection_entry_id,entry_revision)
      values(a.organization_id,p_batch,report_id,e.receipt_id,e.id,chosen.entry_revision);
  end loop;
  insert into receipt_private.report_obligations(organization_id,batch_id) values(a.organization_id,p_batch) returning id into obligation;
  insert into receipt_private.report_revisions(organization_id,batch_id,obligation_id,revision,submission_id)
    values(a.organization_id,p_batch,obligation,1,report_id);
  insert into receipt_private.submission_requests(organization_id,operation_id,actor_id,batch_id,selections,submission_id)
    values(a.organization_id,p_operation,a.id,p_batch,p_selections,report_id);
  return report_id;
end $$;

create function receipt_private.receive_cash(p_obligation uuid,p_operation uuid,p_payer text,p_responsible uuid,
  p_amount text,p_received date,p_reference text,p_notes text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare a public.profiles; prior receipt_private.cash_settlements; settlement_id uuid;
begin
  perform receipt_private.lock_mutations();
  a:=receipt_private.require_actor();
  if a.role<>'EMPLOYEE' or not receipt_private.can(a,'cash_settlement.receive') then
    raise exception 'Cash receiving permission required' using errcode='42501';
  end if;
  if p_amount is null or p_amount !~ '^[0-9]{1,30}(\.[0-9]{1,20})?$' or p_amount::numeric<=0 then
    raise exception 'Positive exact amount required' using errcode='22023';
  end if;
  select * into prior from receipt_private.cash_settlements where organization_id=a.organization_id and operation_id=p_operation;
  if prior.id is not null then
    if prior.actor_id<>a.id then raise exception 'Permission denied' using errcode='42501'; end if;
    if (prior.obligation_id,prior.payer_name,prior.responsible_profile_id,prior.amount,prior.received_on,prior.reference,prior.notes)
      is distinct from (p_obligation,p_payer,p_responsible,p_amount::numeric,p_received,p_reference,p_notes) then
      raise exception 'Operation payload differs' using errcode='22023';
    end if;
    return prior.id;
  end if;
  if not exists (
    select 1 from receipt_private.report_revisions r
    join public.submissions s on (s.organization_id,s.id)=(r.organization_id,r.submission_id)
    where r.organization_id=a.organization_id and r.obligation_id=p_obligation
      and r.revision=(select max(latest.revision) from receipt_private.report_revisions latest
        where latest.organization_id=r.organization_id and latest.obligation_id=r.obligation_id)
      and s.state='SUBMITTED' and s.submitted_by=p_responsible
  ) then raise exception 'Current report or responsible reporter unavailable' using errcode='42501'; end if;
  insert into receipt_private.cash_settlements(organization_id,obligation_id,payer_name,responsible_profile_id,
    amount,received_on,receiver_id,actor_id,reference,notes,operation_id)
    values(a.organization_id,p_obligation,p_payer,p_responsible,p_amount::numeric,p_received,a.id,a.id,p_reference,p_notes,p_operation)
    returning id into settlement_id;
  return settlement_id;
end $$;

create function receipt_private.confirm_physical_return(p_receipt uuid,p_operation uuid,p_received date,p_notes text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare a public.profiles; previous receipt_private.custody_events; prior receipt_private.custody_events; event_id uuid;
begin
  perform receipt_private.lock_mutations();
  a:=receipt_private.require_actor();
  if a.role<>'EMPLOYEE' or not receipt_private.can(a,'physical_receipt.receive') then
    raise exception 'Physical receiving permission required' using errcode='42501';
  end if;
  select * into prior from receipt_private.custody_events where organization_id=a.organization_id and operation_id=p_operation;
  if prior.id is not null then
    if prior.actor_id<>a.id then raise exception 'Permission denied' using errcode='42501'; end if;
    if (prior.receipt_id,prior.event_on,prior.notes,prior.kind) is distinct from
       (p_receipt,p_received,p_notes,'ORGANIZATION_RECEIVED'::text) then
      raise exception 'Operation payload differs' using errcode='22023';
    end if;
    return prior.id;
  end if;
  if not exists(select 1 from public.collection_entries e where e.organization_id=a.organization_id and e.receipt_id=p_receipt
      and upper(btrim(e.outcome)) in ('CANCELLED','RETURNED')) then
    raise exception 'Receipt is not awaiting physical return' using errcode='55000';
  end if;
  select * into previous from receipt_private.custody_events where organization_id=a.organization_id and receipt_id=p_receipt
    order by sequence desc limit 1;
  if previous.kind='ORGANIZATION_RECEIVED' then raise exception 'Receipt was already received' using errcode='55000'; end if;
  insert into receipt_private.custody_events(organization_id,receipt_id,previous_id,sequence,kind,
    actor_id,receiving_profile_id,event_on,notes,operation_id)
    values(a.organization_id,p_receipt,previous.id,coalesce(previous.sequence,0)+1,'ORGANIZATION_RECEIVED',
      a.id,a.id,p_received,p_notes,p_operation) returning id into event_id;
  return event_id;
end $$;

revoke execute on function receipt_private.submit_receipts(uuid,uuid,jsonb),
  receipt_private.receive_cash(uuid,uuid,text,uuid,text,date,text,text),
  receipt_private.confirm_physical_return(uuid,uuid,date,text) from public,anon,authenticated;
commit;
