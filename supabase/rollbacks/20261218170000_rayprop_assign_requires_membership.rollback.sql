do $$
declare d text;
begin
  select pg_get_functiondef('public.admin_assign_provider_partner(text, uuid, boolean)'::regprocedure) into d;
  if position($b$and (exists ($b$ in d) = 0 then raise exception 'anchor not found'; end if;
  d := replace(d, $b$and (exists ($b$, $a$and (role = 'partner' or exists ($a$);
  execute d;
end $$;
