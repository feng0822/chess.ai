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