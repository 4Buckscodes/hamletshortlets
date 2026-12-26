-- ROLLBACK for 20261226140000_team_messages_boardroom.sql.
--
-- NOT a migration. The website tolerates this schema being absent (Horatio's form offers WhatsApp instead),
-- so it can run before or after the website is rolled back.
--
-- Refuses to run while messages exist: they are customer correspondence. Export or erase them first.
begin;

do $guard$
begin
  if to_regclass('public.team_messages') is not null
     and exists (select 1 from public.team_messages where reply_kind <> 'erased') then
    raise exception 'Rollback refused: team_messages holds customer messages. Export or erase them first.';
  end if;
end;
$guard$;

drop function if exists public.admin_erase_team_message(uuid);
drop function if exists public.admin_update_team_message(uuid, text, text, text, text);
drop function if exists public.submit_team_message(text, text, text, boolean, uuid);
drop table if exists public.team_messages;

commit;
