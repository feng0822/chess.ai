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