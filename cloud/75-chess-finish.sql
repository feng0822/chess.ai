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