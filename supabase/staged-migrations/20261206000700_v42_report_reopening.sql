
begin;

alter table public.submissions drop constraint submissions_state_check;
alter table public.submissions add constraint submissions_state_check
  check (state in ('SUBMITTED','RETURNED','APPROVED','REOPENED'));

create table receipt_private.report_reopenings (
  organization_id uuid not null,
  obligation_id uuid not null,
  approved_revision integer not null,
  correction_revision integer not null check (correction_revision=approved_revision+1),
  actor_id uuid not null,
  reason text not null check (nullif(btrim(reason),'') is not null),
  operation_id uuid not null,
  recorded_at timestamptz not null default clock_timestamp(),
  primary key (organization_id,operation_id),
  unique (organization_id,obligation_id,correction_revision),
  foreign key (organization_id,obligation_id,approved_revision)
    references receipt_private.report_revisions(organization_id,obligation_id,revision),
  foreign key (organization_id,obligation_id,correction_revision)
    references receipt_private.report_revisions(organization_id,obligation_id,revision),
  foreign key (organization_id,actor_id) references public.profiles(organization_id,id)
);
alter table receipt_private.report_reopenings enable row level security;
revoke all on receipt_private.report_reopenings from public,anon,authenticated;
create trigger immutable_history before update or delete on receipt_private.report_reopenings
for each row execute function receipt_private.reject_history_change();

create function receipt_private.reopen_report(p_obligation uuid,p_revision integer,p_reason text,p_operation uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare a public.profiles; current_report receipt_private.report_revisions; prior receipt_private.report_reopenings;
  source_report public.submissions; correction uuid;
begin
  perform receipt_private.lock_mutations();
  a:=receipt_private.require_actor();
  if a.role<>'ADMIN' then raise exception 'Admin required' using errcode='42501'; end if;
  if nullif(btrim(p_reason),'') is null or length(p_reason)>500 then
    raise exception 'Reopening reason required' using errcode='22023';
  end if;
  select * into prior from receipt_private.report_reopenings where organization_id=a.organization_id and operation_id=p_operation;
  if prior.operation_id is not null then
    if (prior.obligation_id,prior.approved_revision,prior.actor_id,prior.reason) is distinct from
       (p_obligation,p_revision,a.id,p_reason) then raise exception 'Operation payload differs' using errcode='22023'; end if;
    return prior.correction_revision;
  end if;
  select * into current_report from receipt_private.report_revisions where organization_id=a.organization_id and obligation_id=p_obligation
    order by revision desc limit 1;
  select * into source_report from public.submissions where organization_id=a.organization_id and id=current_report.submission_id for update;
  if current_report.revision is distinct from p_revision or source_report.state is distinct from 'APPROVED' or not exists(
    select 1 from receipt_private.report_approvals ap where ap.organization_id=a.organization_id
      and ap.obligation_id=p_obligation and ap.report_revision=p_revision
  ) then raise exception 'Current approved report required' using errcode='55000'; end if;
  if (select state from receipt_private.batch_closure_events where organization_id=a.organization_id and batch_id=current_report.batch_id
      order by recorded_at desc,operation_id desc limit 1)='CLOSED' then
    raise exception 'Closed batch reopening authority is unresolved' using errcode='55000';
  end if;
  insert into public.submissions(organization_id,batch_id,submitted_by,operation_id,state)
    values(a.organization_id,current_report.batch_id,source_report.submitted_by,p_operation,'REOPENED') returning id into correction;
  insert into receipt_private.report_revisions(organization_id,batch_id,obligation_id,revision,submission_id)
    values(a.organization_id,current_report.batch_id,p_obligation,p_revision+1,correction);
  insert into receipt_private.report_reopenings(organization_id,obligation_id,approved_revision,correction_revision,actor_id,reason,operation_id)
    values(a.organization_id,p_obligation,p_revision,p_revision+1,a.id,p_reason,p_operation);
  -- Retain the original receipt claims until an approved correction workflow
  -- supersedes them within this obligation. A new report cannot claim them.
  return p_revision+1;
end $$;

revoke execute on function receipt_private.reopen_report(uuid,integer,text,uuid) from public,anon,authenticated;
commit;
