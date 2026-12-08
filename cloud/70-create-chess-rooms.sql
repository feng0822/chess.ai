-- 逐条执行；CloudBase 每次只粘贴本文件这一条 SQL。
-- 人人联机：房间表。owner 由 JWT 经 rpc 写入，客户端不能伪造。
create table if not exists public.chess_rooms (
  id bigint generated always as identity primary key,
  code varchar(6) not null unique,
  red_owner text not null,
  black_owner text,
  status text not null default 'waiting',
  result text,
  turn_red boolean not null default true,
  move_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);