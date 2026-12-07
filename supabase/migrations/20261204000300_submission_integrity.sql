
begin;
-- Snapshot creation is internal. No authenticated submission/return RPC is granted.
create function receipt_private.capture_submission_item() returns trigger
language plpgsql set search_path = '' as $$
declare entry public.collection_entries; official public.receipts;
begin
  select * into entry from public.collection_entries
    where (organization_id,batch_id,receipt_id,id)=(new.organization_id,new.batch_id,new.receipt_id,new.collection_entry_id)
    for update;
  if entry.id is null or entry.revision is distinct from new.entry_revision then
    raise exception 'Stale or mismatched collection revision' using errcode='40001';
  end if;
  if entry.outcome is null or lower(btrim(entry.outcome))='pending' then
    raise exception 'Incomplete collection entry' using errcode='22023';
  end if;
  if not exists(select 1 from public.submissions s where (s.organization_id,s.batch_id,s.id)=(new.organization_id,new.batch_id,new.submission_id)
    and s.state='SUBMITTED') then raise exception 'Submission unavailable' using errcode='55000'; end if;
  select * into strict official from public.receipts where organization_id=new.organization_id and id=new.receipt_id for share;
  new.official_number:=official.original_number;
  new.snapshot:=jsonb_build_object(
    'official_revision',official.revision,'expected_amount',official.expected_amount::text,
    'reported_number',entry.reported_number,'outcome',entry.outcome,'reported_amount',entry.reported_amount::text,
    'commission_method',entry.commission_method,'commission_input',entry.commission_input::text,
    'collector_id',entry.collector_id,'reporting_actor_id',entry.recorded_by,'notes',entry.notes);
  return new;
end $$;

create function receipt_private.claim_submission_item() returns trigger
language plpgsql set search_path = '' as $$
begin
  insert into receipt_private.submission_claims(organization_id,receipt_id,item_id)
    values(new.organization_id,new.receipt_id,new.id);
  return new;
end $$;
create trigger capture_submission_item before insert on public.submission_items
for each row execute function receipt_private.capture_submission_item();
create trigger claim_submission_item after insert on public.submission_items
for each row execute function receipt_private.claim_submission_item();
revoke execute on function receipt_private.capture_submission_item(),receipt_private.claim_submission_item() from public,anon,authenticated;
commit;
