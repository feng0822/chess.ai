-- 逐条执行；CloudBase 每次只粘贴本文件这一条 SQL。
-- 人人联机：着法表。(room_id, ply) 唯一保证轮次顺序不可插队。
create table if not exists public.chess_moves (
  id bigint generated always as identity primary key,
  room_id bigint not null references public.chess_rooms(id),
  ply integer not null,
  side text not null,
  owner text not null,
  sr integer not null,
  sc integer not null,
  tr integer not null,
  tc integer not null,
  created_at timestamptz not null default now(),
  unique(room_id, ply)
);