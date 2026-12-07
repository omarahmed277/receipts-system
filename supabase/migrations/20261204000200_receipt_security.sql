
begin;

-- The server resolves identity from the JWT subject and a live, enabled profile.
create function receipt_private.actor() returns public.profiles
language sql stable security definer set search_path = '' as $$
  select p from public.profiles p where p.id = auth.uid() and p.enabled
$$;

create function receipt_private.require_actor() returns public.profiles
language plpgsql stable security definer set search_path = '' as $$
declare a public.profiles := receipt_private.actor();
begin
  if a.id is null then raise exception 'Account unavailable' using errcode='42501'; end if;
  return a;
end $$;

create function receipt_private.can(a public.profiles, capability_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(a.enabled and (
    (a.role='ADMIN' and capability_name in ('progress.read','finance.read','assignment.manage','accounts.manage','documents.read'))
    or (a.role='ACCOUNTANT' and capability_name='finance.read')
    or (a.role='EMPLOYEE' and exists (
      select 1 from public.employee_capabilities c
      where c.organization_id=a.organization_id and c.profile_id=a.id and c.capability=capability_name))
  ),false)
$$;

create function receipt_private.can_read(target_org uuid, capability_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(a.organization_id = target_org and receipt_private.can(a,capability_name), false)
  from receipt_private.actor() a
$$;

create function receipt_private.in_supervisor_scope(org uuid, supervisor uuid, collector uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.collector_supervisors s
    join public.profiles p on (p.organization_id,p.id)=(s.organization_id,s.supervisor_id)
    where s.organization_id=org and s.supervisor_id=supervisor and s.collector_id=collector
      and s.revoked_at is null and p.enabled and p.role='SUPERVISOR')
$$;

create function receipt_private.collector_available(org uuid, collector uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.collectors c left join public.profiles p on (p.organization_id,p.id)=(c.organization_id,c.profile_id)
    where c.organization_id=org and c.id=collector and c.enabled
      and (c.profile_id is null or (p.enabled and p.role='COLLECTOR')))
$$;

create function receipt_private.field_access(a public.profiles, work public.receipt_assignments) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(a.enabled and a.organization_id=work.organization_id and work.revoked_at is null
    and exists(select 1 from public.profiles r where r.organization_id=work.organization_id and r.id=work.reporter_id
      and r.enabled and r.role=case work.mode when 'DIRECT' then 'COLLECTOR' else 'SUPERVISOR' end)
    and (work.collector_id is null or (
      receipt_private.collector_available(work.organization_id,work.collector_id)
      and (work.mode='DIRECT' or receipt_private.in_supervisor_scope(work.organization_id,work.reporter_id,work.collector_id))))
    and ((a.role='SUPERVISOR' and work.mode='SUPERVISOR' and a.id=work.reporter_id)
      or (a.role='COLLECTOR' and exists(select 1 from public.collectors c
        where c.organization_id=work.organization_id and c.id=work.collector_id and c.profile_id=a.id))),false)
$$;

-- Grants allow reads only where the corresponding RLS policy also permits them.
grant select on public.organizations, public.profiles, public.batches, public.receipts,
  public.receipt_assignments, public.collection_entries, public.submissions, public.submission_items to authenticated;

create policy organization_member_read on public.organizations for select to authenticated
using (id=(select (receipt_private.actor()).organization_id));
create policy profile_self_read on public.profiles for select to authenticated
using (id=(select auth.uid()) and enabled);
create policy staff_batch_read on public.batches for select to authenticated
using (receipt_private.can_read(organization_id,'progress.read') or receipt_private.can_read(organization_id,'finance.read'));
create policy staff_receipt_read on public.receipts for select to authenticated
using (receipt_private.can_read(organization_id,'progress.read') or receipt_private.can_read(organization_id,'finance.read'));
create policy staff_assignment_read on public.receipt_assignments for select to authenticated
using (receipt_private.can_read(organization_id,'progress.read') or receipt_private.can_read(organization_id,'assignment.manage'));
create policy staff_collection_read on public.collection_entries for select to authenticated
using (receipt_private.can_read(organization_id,'progress.read') or receipt_private.can_read(organization_id,'finance.read'));
create policy staff_submission_read on public.submissions for select to authenticated
using (receipt_private.can_read(organization_id,'progress.read') or receipt_private.can_read(organization_id,'finance.read'));
create policy staff_submission_item_read on public.submission_items for select to authenticated
using (receipt_private.can_read(organization_id,'progress.read') or receipt_private.can_read(organization_id,'finance.read'));

create function public.get_current_user_context() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare a public.profiles := receipt_private.require_actor();
begin
  return jsonb_build_object('user_id',a.id,'organization_id',a.organization_id,'display_name',a.display_name,'role',a.role,
    'permissions',to_jsonb(array(
      select c from unnest(array['progress.read','finance.read','assignment.manage','accounts.manage','documents.read']) c
      where receipt_private.can(a,c)
      union all select 'assigned.read' where a.role in ('SUPERVISOR','COLLECTOR')
      union all select 'collection.edit' where a.role in ('SUPERVISOR','COLLECTOR')
      union all select 'assignment.delegate' where a.role='SUPERVISOR'
    )));
end $$;

create function public.get_authorized_collectors(p_after uuid default null) returns table(id uuid, display_name text)
language plpgsql stable security definer set search_path = '' as $$
declare a public.profiles := receipt_private.require_actor();
begin
  if a.role not in ('SUPERVISOR','COLLECTOR') and not receipt_private.can(a,'assignment.manage') then
    raise exception 'Permission denied' using errcode='42501';
  end if;
  return query select c.id,c.display_name from public.collectors c
    where c.organization_id=a.organization_id and (p_after is null or c.id>p_after)
      and receipt_private.collector_available(c.organization_id,c.id)
      and (receipt_private.can(a,'assignment.manage') or c.profile_id=a.id
        or (a.role='SUPERVISOR' and receipt_private.in_supervisor_scope(c.organization_id,a.id,c.id)))
    order by c.id limit 100;
end $$;

create function public.get_assigned_batches(p_after uuid default null) returns table(id uuid, label text)
language plpgsql stable security definer set search_path = '' as $$
declare a public.profiles := receipt_private.require_actor();
begin
  if a.role not in ('SUPERVISOR','COLLECTOR') then raise exception 'Permission denied' using errcode='42501'; end if;
  return query select b.id,b.label from public.batches b
    where b.organization_id=a.organization_id and (p_after is null or b.id>p_after)
    and exists (select 1 from public.receipt_assignments w where w.organization_id=b.organization_id and w.batch_id=b.id and receipt_private.field_access(a,w))
    order by b.id limit 100;
end $$;

create function public.get_assigned_receipts(p_batch uuid, p_after uuid default null)
returns table(receipt_id uuid, assignment_id uuid, assignment_revision integer, original_number text, collector_id uuid,
  entry_revision integer, reported_number text, outcome text, reported_amount text, commission_method text,
  commission_input text, notes text, locked boolean)
language plpgsql stable security definer set search_path = '' as $$
declare a public.profiles := receipt_private.require_actor();
begin
  if a.role not in ('SUPERVISOR','COLLECTOR') then raise exception 'Permission denied' using errcode='42501'; end if;
  return query select r.id,w.id,w.revision,r.original_number,w.collector_id,coalesce(e.revision,0),
    e.reported_number,e.outcome,e.reported_amount::text,e.commission_method,e.commission_input::text,e.notes,
    exists(select 1 from receipt_private.submission_claims c where c.organization_id=r.organization_id and c.receipt_id=r.id)
    from public.receipt_assignments w join public.receipts r on (r.organization_id,r.id)=(w.organization_id,w.receipt_id)
      left join public.collection_entries e on (e.organization_id,e.receipt_id,e.assignment_id)=(w.organization_id,w.receipt_id,w.id)
    where w.organization_id=a.organization_id and w.batch_id=p_batch and (p_after is null or r.id>p_after)
      and receipt_private.field_access(a,w)
    order by r.id limit 100;
end $$;

-- Serialize security-sensitive mutations in this single-organization foundation.
-- The receipt ownership uniqueness constraint also protects independent transactions.
create function receipt_private.lock_mutations() returns void
language sql set search_path = '' as $$
  select pg_catalog.pg_advisory_xact_lock(4012026,1)
$$;

create function public.create_assignment(p_batch uuid, p_receipt uuid, p_reporter uuid, p_collector uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare a public.profiles; reporter public.profiles; assignment_mode text;
  assignment_group uuid := gen_random_uuid(); assigned_count integer;
begin
  perform receipt_private.lock_mutations();
  a:=receipt_private.require_actor();
  if not receipt_private.can(a,'assignment.manage') then raise exception 'Permission denied' using errcode='42501'; end if;
  select * into reporter from public.profiles where organization_id=a.organization_id and id=p_reporter and enabled;
  if reporter.role='COLLECTOR' and exists (
      select 1 from public.collectors c where c.organization_id=a.organization_id and c.id=p_collector
        and c.profile_id=p_reporter and c.enabled) then
    assignment_mode:='DIRECT';
  elsif reporter.role='SUPERVISOR' and p_collector is null then
    assignment_mode:='SUPERVISOR';
  else
    raise exception 'Invalid reporting account or collector' using errcode='42501';
  end if;
  if exists (select 1 from public.collection_entries e where e.organization_id=a.organization_id and e.batch_id=p_batch
    and (p_receipt is null or e.receipt_id=p_receipt)) then
    raise exception 'Reassignment with existing collection history requires an approved workflow' using errcode='55000';
  end if;
  with assigned as (
    insert into public.receipt_assignments(organization_id,batch_id,receipt_id,group_id,scope,mode,reporter_id,collector_id,assigned_by)
    select a.organization_id,r.batch_id,r.id,assignment_group,case when p_receipt is null then 'BATCH' else 'RECEIPT' end,
      assignment_mode,p_reporter,p_collector,a.id
    from public.receipts r where r.organization_id=a.organization_id and r.batch_id=p_batch and (p_receipt is null or r.id=p_receipt)
    returning id,receipt_id
  ), audited as (
    insert into receipt_private.audit_logs(organization_id,actor_id,collector_id,action,target_id,after_values)
    select a.organization_id,a.id,p_collector,'ASSIGNMENT_CREATED',id,
      jsonb_build_object('group_id',assignment_group,'receipt_id',receipt_id,'reporter_id',p_reporter) from assigned
    returning id
  ) select count(*) into assigned_count from audited;
  if assigned_count=0 then raise exception 'No assignable receipts' using errcode='22023'; end if;
  return assignment_group;
end $$;

create function public.delegate_assignment(p_assignment uuid, p_collector uuid, p_revision integer)
returns integer language plpgsql security definer set search_path = '' as $$
declare a public.profiles; w public.receipt_assignments;
begin
  perform receipt_private.lock_mutations();
  a:=receipt_private.require_actor();
  select * into w from public.receipt_assignments where organization_id=a.organization_id and id=p_assignment for update;
  if a.role<>'SUPERVISOR' or w.id is null or w.reporter_id<>a.id or w.mode<>'SUPERVISOR'
    or w.revoked_at is not null or not receipt_private.in_supervisor_scope(a.organization_id,a.id,p_collector)
    or not receipt_private.collector_available(a.organization_id,p_collector) then
    raise exception 'Delegation outside authorized scope' using errcode='42501';
  end if;
  if w.revision is distinct from p_revision then raise exception 'Stale assignment revision' using errcode='40001'; end if;
  if w.collector_id is not null then raise exception 'Reassignment requires an approved workflow' using errcode='55000'; end if;
  update public.receipt_assignments set collector_id=p_collector,revision=revision+1 where id=w.id;
  insert into receipt_private.audit_logs(organization_id,actor_id,collector_id,action,target_id,after_values)
    values(a.organization_id,a.id,p_collector,'ASSIGNMENT_DELEGATED',w.id,jsonb_build_object('revision',w.revision+1));
  return w.revision+1;
end $$;

create function public.revoke_assignment(p_assignment uuid, p_revision integer, p_reason text)
returns integer language plpgsql security definer set search_path = '' as $$
declare a public.profiles; w public.receipt_assignments;
begin
  perform receipt_private.lock_mutations();
  a:=receipt_private.require_actor();
  if not receipt_private.can(a,'assignment.manage') then raise exception 'Permission denied' using errcode='42501'; end if;
  select * into w from public.receipt_assignments where organization_id=a.organization_id and id=p_assignment and revoked_at is null for update;
  if w.id is null then raise exception 'Assignment unavailable' using errcode='42501'; end if;
  if w.revision is distinct from p_revision then raise exception 'Stale assignment revision' using errcode='40001'; end if;
  if nullif(btrim(p_reason),'') is null or length(p_reason)>500 then raise exception 'Reason required' using errcode='22023'; end if;
  update public.receipt_assignments set revoked_at=clock_timestamp(),revoked_by=a.id,revision=revision+1 where id=w.id;
  insert into receipt_private.audit_logs(organization_id,actor_id,collector_id,action,target_id,reason,before_values,after_values)
    values(a.organization_id,a.id,w.collector_id,'ASSIGNMENT_REVOKED',w.id,p_reason,
      jsonb_build_object('revision',w.revision),jsonb_build_object('revision',w.revision+1));
  return w.revision+1;
end $$;

create function public.update_authorized_collection_entry(
  p_assignment uuid, p_assignment_revision integer, p_entry_revision integer, p_reported_number text,
  p_outcome text, p_reported_amount text, p_commission_method text, p_commission_input text, p_notes text)
returns integer language plpgsql security definer set search_path = '' as $$
declare a public.profiles; w public.receipt_assignments; e public.collection_entries; new_revision integer;
begin
  perform receipt_private.lock_mutations();
  a:=receipt_private.require_actor();
  select * into w from public.receipt_assignments where organization_id=a.organization_id and id=p_assignment for update;
  if w.id is null or w.collector_id is null or not receipt_private.field_access(a,w) then
    raise exception 'Assignment unavailable' using errcode='42501';
  end if;
  if w.revision is distinct from p_assignment_revision then raise exception 'Stale assignment revision' using errcode='40001'; end if;
  if length(p_reported_number)>256 or length(p_notes)>2000
     or (p_reported_amount is not null and p_reported_amount !~ '^-?[0-9]{1,30}(\.[0-9]{1,20})?$')
     or (p_commission_input is not null and p_commission_input !~ '^-?[0-9]{1,30}(\.[0-9]{1,20})?$') then
    raise exception 'Invalid draft input' using errcode='22023';
  end if;
  select * into e from public.collection_entries where organization_id=a.organization_id and receipt_id=w.receipt_id for update;
  if coalesce(e.revision,0) is distinct from p_entry_revision then raise exception 'Stale collection revision' using errcode='40001'; end if;
  if e.id is not null and e.assignment_id<>w.id then raise exception 'Collection history belongs to a previous assignment' using errcode='55000'; end if;
  if e.id is null then
    insert into public.collection_entries(organization_id,batch_id,receipt_id,assignment_id,collector_id,recorded_by,
      reported_number,outcome,reported_amount,commission_method,commission_input,notes)
    values(a.organization_id,w.batch_id,w.receipt_id,w.id,w.collector_id,a.id,p_reported_number,p_outcome,
      p_reported_amount::numeric,p_commission_method,p_commission_input::numeric,p_notes)
    returning id,revision into e.id,new_revision;
  else
    update public.collection_entries set recorded_by=a.id,reported_number=p_reported_number,outcome=p_outcome,
      reported_amount=p_reported_amount::numeric,commission_method=p_commission_method,commission_input=p_commission_input::numeric,
      notes=p_notes,revision=revision+1,updated_at=clock_timestamp() where id=e.id returning revision into new_revision;
  end if;
  insert into receipt_private.audit_logs(organization_id,actor_id,collector_id,action,target_id,before_values,after_values)
    values(a.organization_id,a.id,w.collector_id,'COLLECTION_UPDATED',e.id,
      jsonb_build_object('revision',e.revision),jsonb_build_object('revision',new_revision));
  return new_revision;
end $$;

create function public.provision_profile(p_profile uuid,p_display_name text,p_role text,p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare a public.profiles;
begin
  perform receipt_private.lock_mutations();
  a:=receipt_private.require_actor();
  if a.role<>'ADMIN' then raise exception 'Permission denied' using errcode='42501'; end if;
  if p_role is null or p_role not in ('ADMIN','EMPLOYEE','ACCOUNTANT','SUPERVISOR','COLLECTOR')
      or nullif(btrim(p_display_name),'') is null or length(p_display_name)>120
      or nullif(btrim(p_reason),'') is null or length(p_reason)>500 then
    raise exception 'Invalid profile details' using errcode='22023';
  end if;
  insert into public.profiles(id,organization_id,display_name,role,enabled)
    values(p_profile,a.organization_id,btrim(p_display_name),p_role,false);
  insert into receipt_private.audit_logs(organization_id,actor_id,action,target_id,reason,after_values)
    values(a.organization_id,a.id,'PROFILE_CREATED',p_profile,p_reason,jsonb_build_object('role',p_role,'enabled',false));
end $$;

create function public.set_account_access(p_profile uuid,p_role text,p_enabled boolean,p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare a public.profiles; target public.profiles;
begin
  perform receipt_private.lock_mutations();
  a:=receipt_private.require_actor();
  if a.role<>'ADMIN' or a.id=p_profile then raise exception 'Permission denied' using errcode='42501'; end if;
  if p_role is null or p_role not in ('ADMIN','EMPLOYEE','ACCOUNTANT','SUPERVISOR','COLLECTOR') or p_enabled is null
      or nullif(btrim(p_reason),'') is null or length(p_reason)>500 then raise exception 'Invalid account change' using errcode='22023'; end if;
  select * into target from public.profiles where organization_id=a.organization_id and id=p_profile for update;
  if target.id is null then raise exception 'Account unavailable' using errcode='42501'; end if;
  if target.role<>p_role and (
    exists(select 1 from public.receipt_assignments w where w.organization_id=a.organization_id and w.reporter_id=target.id and w.revoked_at is null)
    or exists(select 1 from public.collectors c where c.organization_id=a.organization_id and c.profile_id=target.id)
    or exists(select 1 from public.collector_supervisors s where s.organization_id=a.organization_id and s.supervisor_id=target.id and s.revoked_at is null)
  ) then raise exception 'Account has an operational role binding' using errcode='55000'; end if;
  if target.role<>p_role then
    delete from public.employee_capabilities where organization_id=a.organization_id and profile_id=target.id;
    insert into receipt_private.audit_logs(organization_id,actor_id,action,target_id,reason,before_values,after_values)
      values(a.organization_id,a.id,'ROLE_CHANGED',target.id,p_reason,jsonb_build_object('role',target.role),jsonb_build_object('role',p_role));
  end if;
  if target.enabled<>p_enabled then
    insert into receipt_private.audit_logs(organization_id,actor_id,action,target_id,reason,before_values,after_values)
      values(a.organization_id,a.id,case when p_enabled then 'ACCOUNT_ENABLED' else 'ACCOUNT_DISABLED' end,
      target.id,p_reason,jsonb_build_object('enabled',target.enabled),jsonb_build_object('enabled',p_enabled));
  end if;
  update public.profiles set role=p_role,enabled=p_enabled where id=target.id;
end $$;

create function public.set_employee_capability(p_profile uuid,p_capability text,p_allowed boolean,p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare a public.profiles; changed integer;
begin
  perform receipt_private.lock_mutations();
  a:=receipt_private.require_actor();
  if a.role<>'ADMIN' or not exists(select 1 from public.profiles p
      where p.organization_id=a.organization_id and p.id=p_profile and p.role='EMPLOYEE') then
    raise exception 'Permission denied' using errcode='42501';
  end if;
  if p_capability is null or p_capability not in ('progress.read','assignment.manage') or p_allowed is null
     or nullif(btrim(p_reason),'') is null or length(p_reason)>500 then raise exception 'Invalid capability change' using errcode='22023'; end if;
  if p_allowed then
    insert into public.employee_capabilities(organization_id,profile_id,capability) values(a.organization_id,p_profile,p_capability)
    on conflict do nothing;
  else
    delete from public.employee_capabilities where organization_id=a.organization_id and profile_id=p_profile and capability=p_capability;
  end if;
  get diagnostics changed=row_count;
  if changed>0 then
    insert into receipt_private.audit_logs(organization_id,actor_id,action,target_id,reason,before_values,after_values)
      values(a.organization_id,a.id,'CAPABILITY_CHANGED',p_profile,p_reason,
        jsonb_build_object('capability',p_capability,'allowed',not p_allowed),jsonb_build_object('capability',p_capability,'allowed',p_allowed));
  end if;
end $$;

revoke execute on all functions in schema receipt_private from public, anon, authenticated;
grant execute on function receipt_private.actor(),receipt_private.can_read(uuid,text) to authenticated;

-- Revoke Supabase's default grants for each public function explicitly.
do $$
declare routine regprocedure;
begin
  foreach routine in array array[
    'public.get_current_user_context()','public.get_authorized_collectors(uuid)','public.get_assigned_batches(uuid)',
    'public.get_assigned_receipts(uuid,uuid)','public.create_assignment(uuid,uuid,uuid,uuid)',
    'public.delegate_assignment(uuid,uuid,integer)','public.revoke_assignment(uuid,integer,text)',
    'public.update_authorized_collection_entry(uuid,integer,integer,text,text,text,text,text,text)',
    'public.provision_profile(uuid,text,text,text)','public.set_account_access(uuid,text,boolean,text)','public.set_employee_capability(uuid,text,boolean,text)'
  ]::regprocedure[]
  loop
    execute format('revoke execute on function %s from public, anon, authenticated',routine);
    execute format('grant execute on function %s to authenticated',routine);
  end loop;
end $$;

insert into storage.buckets (id,name,public) values
  ('receipt-originals','receipt-originals',false),('receipt-reports','receipt-reports',false),
  ('receipt-approved','receipt-approved',false),('receipt-backups','receipt-backups',false);

create policy receipt_admin_document_read on storage.objects for select to authenticated
using (bucket_id in ('receipt-originals','receipt-reports','receipt-approved')
  and (storage.foldername(name))[1]=(select (receipt_private.actor()).organization_id::text)
  and receipt_private.can_read((select (receipt_private.actor()).organization_id),'documents.read'));

commit;
