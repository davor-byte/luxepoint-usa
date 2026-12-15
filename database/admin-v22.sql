-- Plan de migración V2.2. Ejecutar completo como una transacción en Supabase
-- después de aprobar la vista previa; no contiene datos ficticios.
begin;
create table public.producto_costos (
  producto_id uuid primary key references public.productos(id) on delete cascade,
  costo_unitario numeric(12,2) check (costo_unitario >= 0),
  umbral_stock integer not null default 1 check (umbral_stock >= 0)
);
alter table public.producto_costos enable row level security;
revoke all on public.producto_costos from public, anon, authenticated;
grant select, insert, update on public.producto_costos to authenticated;
create policy costos_admin_select on public.producto_costos for select to authenticated
using (exists(select 1 from public.administradores where user_id=(select auth.uid())));
create policy costos_admin_insert on public.producto_costos for insert to authenticated
with check (exists(select 1 from public.administradores where user_id=(select auth.uid())));
create policy costos_admin_update on public.producto_costos for update to authenticated
using (exists(select 1 from public.administradores where user_id=(select auth.uid())))
with check (exists(select 1 from public.administradores where user_id=(select auth.uid())));

-- Bucket exclusivamente para fotografías públicas de catálogo. No admite HTML/SVG.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('productos-fotos','productos-fotos',true,2097152,array['image/webp','image/png']);
create policy fotos_catalogo_admin_insert on storage.objects for insert to authenticated
with check (bucket_id='productos-fotos' and (storage.foldername(name))[1]='catalogo'
  and exists(select 1 from public.administradores where user_id=(select auth.uid())));
-- Sin UPDATE/DELETE: rutas únicas, caché inmutable, no se sobrescriben archivos.

create function public.admin_guardar_producto(datos jsonb, producto uuid, anterior jsonb, costo numeric, umbral integer)
returns uuid language plpgsql security invoker set search_path='' as $$
declare p public.productos%rowtype; resultado uuid;
begin
 if not exists(select 1 from public.administradores where user_id=(select auth.uid())) then raise exception 'No autorizado'; end if;
 if costo<0 or umbral is null or umbral<0 then raise exception 'Costo o umbral inválido'; end if;
 p:=jsonb_populate_record(null::public.productos,datos);
 if p.precio<=0 or (p.precio_descuento is not null and (p.precio_descuento<=0 or p.precio_descuento>=p.precio)) or (p.oferta_activa and p.precio_descuento is null) then raise exception 'Precio u oferta inválidos'; end if;
 if p.imagen not like 'img/%' and p.imagen not like 'https://%' then raise exception 'Imagen inválida'; end if;
 if producto is null then
  insert into public.productos(nombre,categoria,imagen,etiqueta,descripcion,orden,precio,stock,precio_descuento,oferta_activa,activo)
  values(p.nombre,p.categoria,p.imagen,p.etiqueta,p.descripcion,p.orden,p.precio,p.stock,p.precio_descuento,p.oferta_activa,p.activo)
  returning id into resultado;
 else
  update public.productos as actual set nombre=p.nombre,categoria=p.categoria,imagen=p.imagen,etiqueta=p.etiqueta,descripcion=p.descripcion,orden=p.orden,precio=p.precio,stock=p.stock,precio_descuento=p.precio_descuento,oferta_activa=p.oferta_activa,activo=p.activo
  where actual.id=producto and to_jsonb(actual)=anterior returning id into resultado;
  if not found then raise exception 'Producto modificado por otra sesión; vuelve a abrirlo'; end if;
 end if;
 insert into public.producto_costos(producto_id,costo_unitario,umbral_stock) values(resultado,costo,umbral)
 on conflict(producto_id) do update set costo_unitario=excluded.costo_unitario,umbral_stock=excluded.umbral_stock;
 return resultado;
end $$;
revoke all on function public.admin_guardar_producto(jsonb,uuid,jsonb,numeric,integer) from public,anon;
grant execute on function public.admin_guardar_producto(jsonb,uuid,jsonb,numeric,integer) to authenticated;

create function public.admin_precios_lote(cambios jsonb)
returns integer language plpgsql security invoker set search_path='' as $$
declare c jsonb; n integer:=0; normal numeric; oferta numeric; activa boolean; ids uuid[]:='{}';
begin
 if not exists(select 1 from public.administradores where user_id=(select auth.uid())) then raise exception 'No autorizado'; end if;
 if jsonb_typeof(cambios) is distinct from 'array' or jsonb_array_length(cambios) not between 1 and 500 then raise exception 'Lote inválido'; end if;
 for c in select value from jsonb_array_elements(cambios) order by value->>'id' loop
  if (c->>'id')::uuid=any(ids) then raise exception 'Producto duplicado'; end if;
  ids:=array_append(ids,(c->>'id')::uuid);
  normal:=(c->>'precio')::numeric;oferta:=(c->>'precio_descuento')::numeric;activa:=(c->>'oferta_activa')::boolean;
  if normal is null or normal<=0 or activa is null or (oferta is not null and (oferta<=0 or oferta>=normal)) or (activa and oferta is null) then raise exception 'Precio u oferta inválidos'; end if;
  update public.productos set precio=normal,precio_descuento=oferta,oferta_activa=activa
  where id=(c->>'id')::uuid and precio=(c->'anterior'->>'precio')::numeric
  and precio_descuento is not distinct from (c->'anterior'->>'precio_descuento')::numeric
  and oferta_activa=(c->'anterior'->>'oferta_activa')::boolean;
  if not found then raise exception 'Algún precio cambió desde la consulta. No se aplicó el lote.'; end if;
  n:=n+1;
 end loop;
 return n;
end $$;
revoke all on function public.admin_precios_lote(jsonb) from public,anon;
grant execute on function public.admin_precios_lote(jsonb) to authenticated;

alter table public.pedidos add column pagado_en timestamptz;
alter table public.pedidos drop constraint pedidos_estado_check;
alter table public.pedidos add constraint pedidos_estado_check check (estado in ('pendiente','pagado','enviado','entregado','cancelado'));
-- No permitir al cliente establecer una fecha de pago.
create function public.limpiar_fecha_pago() returns trigger language plpgsql security invoker set search_path='' as $$
begin new.pagado_en:=null;return new;end $$;
revoke all on function public.limpiar_fecha_pago() from public,anon,authenticated;
create trigger limpiar_fecha_pago before insert on public.pedidos for each row execute function public.limpiar_fecha_pago();

-- Conserva el descuento transaccional de stock original. El costo se congela
-- al confirmar pago, no al crear carrito; nulo significa desconocido.
create or replace function public.cambiar_estado_pedido()
returns trigger language plpgsql security invoker set search_path='' as $$
declare linea jsonb; cantidad integer; costo numeric; detalle jsonb:='[]';
begin
 new.items:=old.items;new.pagado_en:=old.pagado_en;
 if new.estado=old.estado then return new;end if;
 if old.estado='pendiente' and new.estado='pagado' then
  for linea in select value from jsonb_array_elements(old.items) order by value->>'id' loop
   cantidad:=(linea->>'cantidad')::integer;
   update public.productos set stock=stock-cantidad where id=(linea->>'id')::uuid and stock>=cantidad;
   if not found then raise exception 'Stock insuficiente para confirmar el pago';end if;
   select costo_unitario into costo from public.producto_costos where producto_id=(linea->>'id')::uuid;
   detalle:=detalle||jsonb_build_array(linea||jsonb_build_object('costo_unitario',costo));
  end loop;
  new.items:=detalle;new.pagado_en:=now();
 elsif (old.estado='pendiente' and new.estado='cancelado') or
       (old.estado='pagado' and new.estado in ('enviado','entregado')) or
       (old.estado='enviado' and new.estado='entregado') then null;
 else raise exception 'Cambio de estado no permitido';end if;
 return new;
end $$;
revoke update on public.pedidos from authenticated;
grant update(estado) on public.pedidos to authenticated;
create index if not exists pedidos_creado_idx on public.pedidos(creado,id);
commit;
