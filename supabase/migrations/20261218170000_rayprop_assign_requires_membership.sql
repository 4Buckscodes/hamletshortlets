-- Aligns the admin assign check with the partner functions: an assignee must
-- hold an active Partner Network membership, otherwise they would be assigned
-- but refused on every call. NOT yet applied to production.
do $$
declare d text;
begin
  select pg_get_functiondef('public.admin_assign_provider_partner(text, uuid, boolean)'::regprocedure) into d;
  if position($a$and (role = 'partner' or exists ($a$ in d) = 0 then
    raise exception 'assign anchor not found; refusing to patch';
  end if;
  d := replace(d, $a$and (role = 'partner' or exists ($a$, $b$and (exists ($b$);
  execute d;
end $$;
