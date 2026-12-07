-- Restore the narrowly scoped API permissions required by the owner-agent deal board.
--
-- The global table-privilege hardening migration (20261130203939) runs after the
-- original owner-agent table migration. It intentionally revokes direct writes from
-- authenticated unless explicitly allow-listed. Keep this table's PostgREST access
-- explicit here; RLS remains the row-level authorization boundary.
--
-- anon receives no access. service_role retains its existing privileges.
revoke all on public.owner_agent_deal_offers from anon, authenticated;
grant select, insert, update on public.owner_agent_deal_offers to authenticated;
