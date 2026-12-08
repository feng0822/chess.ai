-- 逐条执行；CloudBase 每次只粘贴本文件这一条 SQL。
-- 只读开放：房间与着法可被匿名/登录用户读取（房间码即入口）；写入只走 definer 函数。
grant select on public.chess_rooms, public.chess_moves to anon, authenticated;