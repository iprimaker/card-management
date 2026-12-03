-- Restore the preceding general/admin Git commits first.
-- Disable public delivery while preserving notices and audit history.
revoke execute on function public.card_system_notices_public() from anon,authenticated;
-- Re-enable after recovery:
-- grant execute on function public.card_system_notices_public() to anon,authenticated;
