
begin;

create function receipt_private.configure_batch_period(p_batch uuid,p_operation uuid,p_starts date,p_deadline date,p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare a public.profiles; prior receipt_private.batch_period_events; event_id uuid;
begin
  perform receipt_private.lock_mutations();
  a:=receipt_private.require_actor();
  if a.role<>'ADMIN' then raise exception 'Admin required' using errcode='42501'; end if;
  select * into prior from receipt_private.batch_period_events where organization_id=a.organization_id and operation_id=p_operation;
  if prior.id is not null then
    if (prior.batch_id,prior.actor_id,prior.starts_on,prior.deadline_on,prior.reason) is distinct from
       (p_batch,a.id,p_starts,p_deadline,p_reason) then raise exception 'Operation payload differs' using errcode='22023'; end if;
    return prior.id;
  end if;
  if exists(select 1 from receipt_private.batch_period_events where organization_id=a.organization_id and batch_id=p_batch) then
    raise exception 'Deadline adjustment authority requires approval' using errcode='55000';
  end if;
  insert into receipt_private.batch_period_events(organization_id,batch_id,revision,starts_on,deadline_on,actor_id,reason,operation_id)
    values(a.organization_id,p_batch,1,p_starts,p_deadline,a.id,p_reason,p_operation) returning id into event_id;
  return event_id;
end $$;

create function receipt_private.record_collection_attempt(
  p_assignment uuid,p_assignment_revision integer,p_entry_revision integer,p_outcome text,p_attempted date,
  p_next date,p_reported_number text,p_gross text,p_notes text,p_operation uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare a public.profiles; w public.receipt_assignments; current_entry public.collection_entries;
  official public.receipts; prior receipt_private.collection_attempts; result integer;
begin
  perform receipt_private.lock_mutations();
  a:=receipt_private.require_actor();
  select * into w from public.receipt_assignments where organization_id=a.organization_id and id=p_assignment for update;
  if w.id is null or w.collector_id is null or not receipt_private.field_access(a,w) then
    raise exception 'Assignment unavailable' using errcode='42501';
  end if;
  if p_outcome is null or p_outcome not in ('PENDING','COLLECTED','UNCOLLECTED','DEFERRED','CANCELLED','RETURNED') then
    raise exception 'Invalid collection outcome' using errcode='22023';
  end if;
  if p_gross is not null and p_gross !~ '^[0-9]{1,30}(\.[0-9]{1,20})?$' then
    raise exception 'Invalid gross amount' using errcode='22023';
  end if;
  select * into prior from receipt_private.collection_attempts where organization_id=a.organization_id and operation_id=p_operation;
  -- Duplicate attempts cannot become another write. Changed payload is not an
  -- authorized replay. The synchronization contract will add replay envelopes.
  if prior.id is not null then raise exception 'Attempt operation was already used' using errcode='23505'; end if;
  select * into strict official from public.receipts r where (r.organization_id,r.id)=(w.organization_id,w.receipt_id);
  select * into current_entry from public.collection_entries e where (e.organization_id,e.receipt_id)=(w.organization_id,w.receipt_id);
  if upper(btrim(current_entry.outcome)) in ('COLLECTED','CANCELLED','RETURNED')
    and upper(btrim(current_entry.outcome)) is distinct from p_outcome then
    raise exception 'Terminal outcome correction requires an approved workflow' using errcode='55000';
  end if;
  if p_outcome='COLLECTED' and (p_gross is null or p_gross::numeric<=0 or p_gross::numeric is distinct from official.expected_amount) then
    raise exception 'Reported gross must represent the full official amount' using errcode='22023';
  end if;
  if p_outcome<>'COLLECTED' and coalesce(p_gross::numeric,0)<>0 then
    raise exception 'Open and non-collected outcomes cannot record gross' using errcode='22023';
  end if;
  result:=public.update_authorized_collection_entry(p_assignment,p_assignment_revision,p_entry_revision,
    p_reported_number,p_outcome,p_gross,current_entry.commission_method,current_entry.commission_input::text,p_notes);
  insert into receipt_private.collection_attempts(organization_id,batch_id,receipt_id,assignment_id,actor_id,collector_id,
    outcome,attempted_on,next_attempt_on,entry_revision,notes,operation_id)
    values(a.organization_id,w.batch_id,w.receipt_id,w.id,a.id,w.collector_id,p_outcome,p_attempted,p_next,result,p_notes,p_operation);
  return result;
end $$;

create function receipt_private.find_official_receipt(p_original_number text)
returns table(id uuid,batch_id uuid,original_number text)
language plpgsql stable security definer set search_path = '' as $$
declare a public.profiles:=receipt_private.require_actor();
begin
  if not (receipt_private.can(a,'progress.read') or receipt_private.can(a,'finance.read')) then
    raise exception 'Permission denied' using errcode='42501';
  end if;
  return query select r.id,r.batch_id,r.original_number from public.receipts r
    where r.organization_id=a.organization_id and (r.original_number collate "C")=(p_original_number collate "C");
end $$;

revoke execute on function receipt_private.configure_batch_period(uuid,uuid,date,date,text),
  receipt_private.record_collection_attempt(uuid,integer,integer,text,date,date,text,text,text,uuid),
  receipt_private.find_official_receipt(text) from public,anon,authenticated;
commit;
