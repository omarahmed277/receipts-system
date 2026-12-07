begin;

-- No client grant. The whole correction either replaces the original claims
-- within the same obligation or leaves the paid, approved history untouched.
create function receipt_private.resubmit_correction(p_obligation uuid,p_revision integer,p_operation uuid,p_entries jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare a public.profiles; revision_row receipt_private.report_revisions;
  original receipt_private.report_revisions; reopening receipt_private.report_reopenings;
  correction public.submissions; previous_request receipt_private.submission_requests;
  entry public.collection_entries; assignment public.receipt_assignments; chosen record;
  new_revision integer; item_count integer;
begin
  perform receipt_private.lock_mutations();
  a:=receipt_private.require_actor();
  if a.role not in ('SUPERVISOR','COLLECTOR') then
    raise exception 'Reporting role required' using errcode='42501';
  end if;
  if p_operation is null or jsonb_typeof(p_entries) is distinct from 'array' then
    raise exception 'Correction operation and entries required' using errcode='22023';
  end if;
  if jsonb_array_length(p_entries) not between 1 and 500 then
    raise exception 'Invalid correction entry count' using errcode='22023';
  end if;
  select * into revision_row from receipt_private.report_revisions
    where organization_id=a.organization_id and obligation_id=p_obligation and revision=p_revision;
  select * into correction from public.submissions where organization_id=a.organization_id and id=revision_row.submission_id;
  if correction.id is null or correction.submitted_by<>a.id then
    raise exception 'Correction unavailable to this reporter' using errcode='42501';
  end if;
  select * into previous_request from receipt_private.submission_requests
    where organization_id=a.organization_id and operation_id=p_operation;
  if previous_request.operation_id is not null then
    if (previous_request.actor_id,previous_request.submission_id,previous_request.selections)
      is distinct from (a.id,correction.id,p_entries) then
      raise exception 'Operation payload differs' using errcode='22023';
    end if;
    return correction.id;
  end if;
  if correction.state<>'REOPENED' or exists(select 1 from receipt_private.report_revisions r
    where r.organization_id=a.organization_id and r.obligation_id=p_obligation and r.revision>p_revision) then
    raise exception 'Current correction required' using errcode='55000';
  end if;
  select * into strict reopening from receipt_private.report_reopenings where organization_id=a.organization_id
    and obligation_id=p_obligation and correction_revision=p_revision;
  select * into strict original from receipt_private.report_revisions where organization_id=a.organization_id
    and obligation_id=p_obligation and revision=reopening.approved_revision;
  select count(*) into item_count from public.submission_items i where i.organization_id=a.organization_id
    and i.submission_id=original.submission_id;
  if item_count<>jsonb_array_length(p_entries) then raise exception 'Correction must cover the original receipt set' using errcode='22023'; end if;

  update public.submissions set state='SUBMITTED',submitted_at=clock_timestamp()
    where organization_id=a.organization_id and id=correction.id;
  for chosen in select v.* from jsonb_to_recordset(p_entries) v(
      receipt_id uuid, entry_revision integer, assignment_revision integer, outcome text,
      attempted_on date, reported_number text, gross text, notes text)
      order by v.receipt_id
  loop
    select e.* into entry from public.collection_entries e
      join receipt_private.submission_claims c on (c.organization_id,c.receipt_id)=(e.organization_id,e.receipt_id)
      join public.submission_items i on (i.organization_id,i.receipt_id,i.id)=(c.organization_id,c.receipt_id,c.item_id)
      where e.organization_id=a.organization_id and e.receipt_id=chosen.receipt_id and i.submission_id=original.submission_id
      for update of e;
    if entry.id is null then raise exception 'Receipt is outside the original correction set' using errcode='22023'; end if;
    select * into assignment from public.receipt_assignments w where w.organization_id=a.organization_id and w.id=entry.assignment_id;
    if not receipt_private.field_access(a,assignment) then raise exception 'Assignment unavailable' using errcode='42501'; end if;
    delete from receipt_private.submission_claims where organization_id=a.organization_id and receipt_id=entry.receipt_id;
    new_revision:=receipt_private.record_collection_attempt(assignment.id,chosen.assignment_revision,
      chosen.entry_revision,chosen.outcome,chosen.attempted_on,null,chosen.reported_number,chosen.gross,chosen.notes,gen_random_uuid());
    insert into public.submission_items(organization_id,batch_id,submission_id,receipt_id,collection_entry_id,entry_revision)
      values(a.organization_id,revision_row.batch_id,correction.id,entry.receipt_id,entry.id,new_revision);
  end loop;
  insert into receipt_private.submission_requests(organization_id,operation_id,actor_id,batch_id,selections,submission_id)
    values(a.organization_id,p_operation,a.id,revision_row.batch_id,p_entries,correction.id);
  return correction.id;
end $$;

revoke execute on function receipt_private.resubmit_correction(uuid,integer,uuid,jsonb) from public,anon,authenticated;
commit;
