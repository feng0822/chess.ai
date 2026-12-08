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