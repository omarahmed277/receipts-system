
-- Explicitly invoked by a test operator or the in-memory test harness. CLI auto-seeding is disabled.
begin;
do $$
begin
  if current_setting('receipt.fixture_sandbox',true) is distinct from 'receipt-system-local'
     or length(coalesce(current_setting('receipt.fixture_password',true),'')) < 12 then
    raise exception 'Synthetic fixture marker and temporary password required';
  end if;
  if exists(select 1 from public.organizations where id<>'10000000-0000-4000-8000-000000000001')
     or exists(select 1 from auth.users where email is null or email not in (
       'admin@example.invalid','employee@example.invalid','restricted@example.invalid',
       'accountant@example.invalid','supervisor@example.invalid','supervisor2@example.invalid',
       'collector@example.invalid','collector2@example.invalid','disabled@example.invalid')) then
    raise exception 'Seed requires a dedicated disposable database';
  end if;
end $$;

insert into public.organizations(id,name)
values('10000000-0000-4000-8000-000000000001','Synthetic Receipt Organization') on conflict do nothing;

with accounts(n, email) as (values
  (1,'admin'),(2,'employee'),(3,'restricted'),(4,'accountant'),(5,'supervisor'),
  (6,'supervisor2'),(7,'collector'),(8,'collector2'),(9,'disabled'))
insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,
  created_at,updated_at,confirmation_token,recovery_token,email_change,email_change_token_new,email_change_token_current,reauthentication_token,phone_change,phone_change_token)
select '00000000-0000-0000-0000-000000000000',
  ('20000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'authenticated','authenticated',email||'@example.invalid',
  extensions.crypt(current_setting('receipt.fixture_password'),extensions.gen_salt('bf')),now(),
  '{"provider":"email","providers":["email"]}','{}',now(),now(),'','','','','','','',''
from accounts on conflict do nothing;

insert into auth.identities(id,user_id,provider_id,identity_data,provider,created_at,updated_at)
select id,id,id::text,jsonb_build_object('sub',id::text,'email',email,'email_verified',true),
  'email',now(),now() from auth.users where email like '%@example.invalid' on conflict do nothing;

with accounts(n,role) as (values
  (1,'ADMIN'),(2,'EMPLOYEE'),(3,'EMPLOYEE'),(4,'ACCOUNTANT'),(5,'SUPERVISOR'),
  (6,'SUPERVISOR'),(7,'COLLECTOR'),(8,'COLLECTOR'),(9,'COLLECTOR'))
insert into public.profiles(id,organization_id,display_name,role,enabled)
select ('20000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'10000000-0000-4000-8000-000000000001',
  'Synthetic account '||n,role,n<>9 from accounts on conflict do nothing;

insert into public.employee_capabilities(organization_id,profile_id,capability) values
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','progress.read'),
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','assignment.manage') on conflict do nothing;

with field(n,profile) as (values(1,7),(2,8),(3,null),(4,null),(5,9))
insert into public.collectors(id,organization_id,profile_id,display_name)
select ('30000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'10000000-0000-4000-8000-000000000001',
  ('20000000-0000-4000-8000-'||lpad(profile::text,12,'0'))::uuid,'Synthetic collector '||n
from field on conflict do nothing;

insert into public.collector_supervisors(organization_id,supervisor_id,collector_id) values
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000005','30000000-0000-4000-8000-000000000003'),
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000006','30000000-0000-4000-8000-000000000004') on conflict do nothing;

insert into public.batches(id,organization_id,label) values
 ('40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Synthetic direct batch'),
 ('40000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','Synthetic supervisor batch'),
 ('40000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','Synthetic unassigned batch')
on conflict do nothing;

with rows(n,batch,number,amount) as (values
 (1,1,'0007',150.000001),(2,1,'0008',0),(3,1,'0007',null),(4,1,'0010',25),
 (5,2,'0011',42),(6,2,'0012',80),(7,3,'0013',10),(8,3,'0014',20),(9,1,'0015',33))
insert into public.receipts(id,organization_id,batch_id,original_number,expected_amount)
select ('50000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'10000000-0000-4000-8000-000000000001',
 ('40000000-0000-4000-8000-'||lpad(batch::text,12,'0'))::uuid,number,amount from rows on conflict do nothing;

with work(n,batch,reporter,collector,mode,revoked) as (values
 (1,1,7,1,'DIRECT',false),(2,1,7,1,'DIRECT',false),(3,1,7,1,'DIRECT',true),
 (4,1,8,2,'DIRECT',false),(5,2,5,3,'SUPERVISOR',false),(6,2,5,null,'SUPERVISOR',false),(9,1,7,1,'DIRECT',false))
insert into public.receipt_assignments(id,organization_id,batch_id,receipt_id,group_id,scope,mode,reporter_id,collector_id,assigned_by,revoked_at,revoked_by)
select ('60000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'10000000-0000-4000-8000-000000000001',
 ('40000000-0000-4000-8000-'||lpad(batch::text,12,'0'))::uuid,('50000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,
 ('61000000-0000-4000-8000-'||lpad(batch::text,12,'0'))::uuid,'BATCH',mode,
 ('20000000-0000-4000-8000-'||lpad(reporter::text,12,'0'))::uuid,('30000000-0000-4000-8000-'||lpad(collector::text,12,'0'))::uuid,
 '20000000-0000-4000-8000-000000000001',case when revoked then now() end,
 case when revoked then '20000000-0000-4000-8000-000000000001'::uuid end from work on conflict do nothing;

with entries(n,reported,outcome,amount) as (values(1,'0007','collected',150.000001),(2,'0008','uncollected',0),(9,'0015','pending',null))
insert into public.collection_entries(id,organization_id,batch_id,receipt_id,assignment_id,collector_id,recorded_by,reported_number,outcome,reported_amount)
select ('70000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'10000000-0000-4000-8000-000000000001',
 '40000000-0000-4000-8000-000000000001',('50000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,
 ('60000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,
 '30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000007',reported,outcome,amount
from entries on conflict do nothing;

with rows(n) as (values(1),(2))
insert into public.submissions(id,organization_id,batch_id,submitted_by,operation_id)
select ('80000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'10000000-0000-4000-8000-000000000001',
 '40000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000007',
 ('81000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid from rows on conflict do nothing;

with rows(n) as (values(1),(2))
insert into public.submission_items(id,organization_id,batch_id,submission_id,receipt_id,collection_entry_id,entry_revision)
select ('90000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'10000000-0000-4000-8000-000000000001',
 '40000000-0000-4000-8000-000000000001',('80000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,
 ('50000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,('70000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,1
from rows where not exists(select 1 from public.submission_items s where s.id=('90000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid);
commit;
