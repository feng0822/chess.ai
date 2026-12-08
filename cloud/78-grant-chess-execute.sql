-- 逐条执行；CloudBase 每次只粘贴本文件这一条 SQL。
-- 联机函数授权：匿名与登录用户可执行。
grant execute on function public.chess_create_room(), public.chess_join_room(text), public.chess_push_move(bigint, integer, integer, integer, integer), public.chess_finish(bigint, text), public.chess_resign(bigint) to anon, authenticated;