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