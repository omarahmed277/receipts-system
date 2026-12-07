
begin;

create function receipt_private.record_commission(p_item uuid,p_override text,p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare a public.profiles; item public.submission_items; rule receipt_private.commission_rules;
  prior receipt_private.commission_evidence; gross numeric; basis_amount numeric; raw numeric; result uuid;
begin
  perform receipt_private.lock_mutations();
  a:=receipt_private.require_actor();
  if a.role not in ('ADMIN','ACCOUNTANT') then raise exception 'Finance role required' using errcode='42501'; end if;
  select i.* into item from public.submission_items i join public.submissions s
    on (s.organization_id,s.id)=(i.organization_id,i.submission_id)
    join receipt_private.submission_claims c on (c.organization_id,c.receipt_id,c.item_id)=(i.organization_id,i.receipt_id,i.id)
    where i.organization_id=a.organization_id and i.id=p_item and s.state='SUBMITTED';
  if item.id is null then raise exception 'Current submitted receipt required' using errcode='55000'; end if;
  if item.snapshot->>'outcome'<>'COLLECTED' then
    raise exception 'This snapshot cannot receive commission' using errcode='22023';
  end if;
  gross:=(item.snapshot->>'reported_amount')::numeric;
  select * into prior from receipt_private.commission_evidence c where c.organization_id=a.organization_id and c.item_id=p_item
    order by c.version desc limit 1;
  if p_override is not null then
    if prior.id is null or nullif(btrim(p_reason),'') is null or length(p_reason)>500
       or p_override !~ '^[0-9]{1,30}(\.[0-9]{1,20})?$' or round(p_override::numeric,0)>gross then
      raise exception 'Override requires prior calculation, valid amount and reason' using errcode='22023';
    end if;
    insert into receipt_private.commission_evidence(organization_id,receipt_id,item_id,version,rule_id,
      basis_amount,calculated,override_amount,override_actor_id,override_reason)
      values(a.organization_id,item.receipt_id,item.id,prior.version+1,prior.rule_id,prior.basis_amount,
        prior.calculated,p_override::numeric,a.id,p_reason) returning id into result;
    return result;
  end if;
  if prior.id is not null then return prior.id; end if;
  select * into rule from receipt_private.commission_rules r where r.organization_id=a.organization_id
    and r.collector_id=(item.snapshot->>'collector_id')::uuid and (r.receipt_id is null or r.receipt_id=item.receipt_id)
    order by (r.receipt_id is not null) desc,r.version desc limit 1;
  if rule.id is null then raise exception 'Versioned commission rule required' using errcode='55000'; end if;
  if rule.method='PERCENTAGE' then
    basis_amount:=case rule.basis when 'GROSS' then gross else (item.snapshot->>'expected_amount')::numeric end;
    if basis_amount is null or basis_amount<0 then raise exception 'Commission basis unavailable' using errcode='22023'; end if;
    raw:=basis_amount * rule.input * 0.01::numeric;
  else
    raw:=rule.input;
  end if;
  if round(raw,0)>gross then raise exception 'Commission exceeds collected gross' using errcode='22023'; end if;
  insert into receipt_private.commission_evidence(organization_id,receipt_id,item_id,version,rule_id,basis_amount,calculated)
    values(a.organization_id,item.receipt_id,item.id,1,rule.id,basis_amount,raw) returning id into result;
  return result;
end $$;

revoke execute on function receipt_private.record_commission(uuid,text,text) from public,anon,authenticated;
commit;
