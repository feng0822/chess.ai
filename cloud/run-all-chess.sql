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

-- 逐条执行；CloudBase 每次只粘贴本文件这一条 SQL。
-- 创建房间：服务端生成 6 位房间码，创建者执红。
create or replace function public.chess_create_room()
returns jsonb
language plpgsql
security definer
as $$
declare
  v_uid text := public.tribe_uid();
  v_code text;
  v_id bigint;
  v_alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if v_uid = '' then raise exception 'NOT_SIGNED_IN'; end if;
  loop
    v_code := '';
    for i in 1..6 loop
      v_code := v_code || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.chess_rooms where code = v_code);
  end loop;
  insert into public.chess_rooms (code, red_owner) values (v_code, v_uid) returning id into v_id;
  return jsonb_build_object('room_id', v_id, 'code', v_code, 'side', 'red', 'status', 'waiting');
end;
$$;

-- 逐条执行；CloudBase 每次只粘贴本文件这一条 SQL。
-- 加入房间：第二位玩家执黑；原成员重连返回原执子；满员拒绝。
create or replace function public.chess_join_room(p_code text)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_uid text := public.tribe_uid();
  v_room public.chess_rooms%rowtype;
begin
  if v_uid = '' then raise exception 'NOT_SIGNED_IN'; end if;
  select * into v_room from public.chess_rooms where code = upper(trim(coalesce(p_code, ''))) for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if v_uid = v_room.red_owner then
    return jsonb_build_object('room_id', v_room.id, 'code', v_room.code, 'side', 'red', 'status', v_room.status, 'move_count', v_room.move_count);
  end if;
  if v_room.black_owner is null and v_room.status = 'waiting' then
    update public.chess_rooms set black_owner = v_uid, status = 'playing', updated_at = now() where id = v_room.id;
    return jsonb_build_object('room_id', v_room.id, 'code', v_room.code, 'side', 'black', 'status', 'playing', 'move_count', 0);
  end if;
  if v_uid = v_room.black_owner then
    return jsonb_build_object('room_id', v_room.id, 'code', v_room.code, 'side', 'black', 'status', v_room.status, 'move_count', v_room.move_count);
  end if;
  raise exception 'ROOM_FULL';
end;
$$;

-- 逐条执行；CloudBase 每次只粘贴本文件这一条 SQL。
-- 推送着法：服务端校验成员身份、轮次归属与坐标范围；轮次与计数原子推进。
-- 象棋规则合法性由双方客户端规则内核校验（接收方先 simulateMove 再落子）。
create or replace function public.chess_push_move(p_room bigint, p_sr integer, p_sc integer, p_tr integer, p_tc integer)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_uid text := public.tribe_uid();
  v_room public.chess_rooms%rowtype;
  v_side text;
  v_ply integer;
begin
  if v_uid = '' then raise exception 'NOT_SIGNED_IN'; end if;
  select * into v_room from public.chess_rooms where id = p_room for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if v_uid = v_room.red_owner then v_side := 'red';
  elsif v_uid = v_room.black_owner then v_side := 'black';
  else raise exception 'NOT_MEMBER'; end if;
  if v_room.status <> 'playing' then raise exception 'NOT_PLAYING'; end if;
  if v_room.turn_red <> (v_side = 'red') then raise exception 'NOT_YOUR_TURN'; end if;
  if p_sr is null or p_sr < 0 or p_sr > 9 or p_sc is null or p_sc < 0 or p_sc > 8
     or p_tr is null or p_tr < 0 or p_tr > 9 or p_tc is null or p_tc < 0 or p_tc > 8 then
    raise exception 'BAD_COORD';
  end if;
  v_ply := v_room.move_count + 1;
  insert into public.chess_moves (room_id, ply, side, owner, sr, sc, tr, tc)
    values (v_room.id, v_ply, v_side, v_uid, p_sr, p_sc, p_tr, p_tc);
  update public.chess_rooms
    set move_count = v_ply, turn_red = not v_room.turn_red, updated_at = now()
    where id = v_room.id;
  return jsonb_build_object('ply', v_ply, 'turn_red', not v_room.turn_red);
end;
$$;

-- 逐条执行；CloudBase 每次只粘贴本文件这一条 SQL。
-- 终局上报：将死/困毙由行棋方客户端规则内核判定后上报；幂等，冲突拒绝。
create or replace function public.chess_finish(p_room bigint, p_result text)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_uid text := public.tribe_uid();
  v_room public.chess_rooms%rowtype;
begin
  if v_uid = '' then raise exception 'NOT_SIGNED_IN'; end if;
  if p_result not in ('red', 'black') then raise exception 'BAD_RESULT'; end if;
  select * into v_room from public.chess_rooms where id = p_room for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if v_uid <> v_room.red_owner and v_uid <> v_room.black_owner then raise exception 'NOT_MEMBER'; end if;
  if v_room.status = 'finished' then
    if v_room.result = p_result then
      return jsonb_build_object('status', 'finished', 'result', v_room.result);
    end if;
    raise exception 'RESULT_CONFLICT';
  end if;
  if v_room.status <> 'playing' then raise exception 'NOT_PLAYING'; end if;
  update public.chess_rooms set status = 'finished', result = p_result, updated_at = now() where id = v_room.id;
  return jsonb_build_object('status', 'finished', 'result', p_result);
end;
$$;

-- 逐条执行；CloudBase 每次只粘贴本文件这一条 SQL。
-- 认输：服务端直接判对方胜。
create or replace function public.chess_resign(p_room bigint)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_uid text := public.tribe_uid();
  v_room public.chess_rooms%rowtype;
  v_result text;
begin
  if v_uid = '' then raise exception 'NOT_SIGNED_IN'; end if;
  select * into v_room from public.chess_rooms where id = p_room for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if v_uid = v_room.red_owner then v_result := 'black';
  elsif v_uid = v_room.black_owner then v_result := 'red';
  else raise exception 'NOT_MEMBER'; end if;
  if v_room.status = 'finished' then
    return jsonb_build_object('status', 'finished', 'result', v_room.result);
  end if;
  if v_room.status <> 'playing' then raise exception 'NOT_PLAYING'; end if;
  update public.chess_rooms set status = 'finished', result = v_result, updated_at = now() where id = v_room.id;
  return jsonb_build_object('status', 'finished', 'result', v_result);
end;
$$;

-- 逐条执行；CloudBase 每次只粘贴本文件这一条 SQL。
-- 只读开放：房间与着法可被匿名/登录用户读取（房间码即入口）；写入只走 definer 函数。
grant select on public.chess_rooms, public.chess_moves to anon, authenticated;

-- 逐条执行；CloudBase 每次只粘贴本文件这一条 SQL。
-- 联机函数授权：匿名与登录用户可执行。
grant execute on function public.chess_create_room(), public.chess_join_room(text), public.chess_push_move(bigint, integer, integer, integer, integer), public.chess_finish(bigint, text), public.chess_resign(bigint) to anon, authenticated;

