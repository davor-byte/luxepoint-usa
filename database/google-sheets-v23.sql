-- LuxePoint: conexión de informes de solo lectura a una única hoja privada.
-- Nunca se almacena el token en claro. No se exportan datos personales de compradores.
begin;
create schema lp_reports;
revoke all on schema lp_reports from public, anon, authenticated;
grant usage on schema lp_reports to anon, authenticated;
create table lp_reports.config (
  id boolean primary key default true check(id),
  sheet_url text,
  token_hash bytea,
  configured_at timestamptz,
  last_read timestamptz
);
alter table lp_reports.config enable row level security;
revoke all on lp_reports.config from public, anon, authenticated;
insert into lp_reports.config(id) values(true);

create function lp_reports.require_admin() returns void language plpgsql security invoker set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from public.administradores a where a.user_id=auth.uid()) then
  raise exception 'No autorizado' using errcode='42501';
 end if;
end $$;
revoke all on function lp_reports.require_admin() from public,anon,authenticated;

create function lp_reports.admin_config() returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 perform lp_reports.require_admin();
 select jsonb_build_object('url',sheet_url,'activa',token_hash is not null,'configurada',configured_at,'ultima_consulta',last_read)
 into result from lp_reports.config where id=true;
 return result;
end $$;

create function lp_reports.admin_connect(p_url text) returns jsonb language plpgsql security definer set search_path='' as $$
declare secret text;
begin
 perform lp_reports.require_admin();
 if p_url is null or p_url !~ '^https://docs\.google\.com/spreadsheets/d/[A-Za-z0-9_-]{10,100}/edit$' then
  raise exception 'Introduce el enlace válido de una hoja de Google';
 end if;
 secret:=encode(extensions.gen_random_bytes(32),'hex');
 update lp_reports.config set sheet_url=p_url,token_hash=extensions.digest(convert_to(secret,'UTF8'),'sha256'),configured_at=now(),last_read=null where id=true;
 return jsonb_build_object('url',p_url,'token',secret);
end $$;

create function lp_reports.admin_disconnect() returns void language plpgsql security definer set search_path='' as $$
begin
 perform lp_reports.require_admin();
 update lp_reports.config set sheet_url=null,token_hash=null,configured_at=null,last_read=null where id=true;
end $$;

create function lp_reports.snapshot(p_token text) returns jsonb language plpgsql security definer set search_path='' as $$
declare payload jsonb;
begin
 if p_token is null or p_token !~ '^[a-f0-9]{64}$' then
  raise exception 'Clave de reportes no válida' using errcode='42501';
 end if;
 update lp_reports.config set last_read=now() where id=true and token_hash=extensions.digest(convert_to(p_token,'UTF8'),'sha256');
 if not found then raise exception 'Clave de reportes no válida' using errcode='42501'; end if;
 -- Falla de forma explícita si en el futuro se supera esta capacidad, no trunca datos.
 if (select count(*) from public.pedidos)>10000 or (select count(*) from public.productos)>10000 then
  raise exception 'El reporte necesita paginación antes de ampliar su capacidad';
 end if;
 with pedidos as (
  select p.id,p.creado,p.pagado_en,p.estado,p.total,
    to_char(p.creado at time zone 'America/Lima','YYYY-MM') mes,
    case when lower(p.metodo) in ('yape/plin','yape / plin','yape','plin','transferencia','transferencia bcp / bbva','tarjeta','mercado pago') then p.metodo else 'Otro' end metodo,
    p.estado in ('pagado','enviado','entregado') confirmado,p.items
    from public.pedidos p
 ), detalle as (
  select p.id,p.mes,p.estado,p.confirmado,i->>'id' producto_id,i->>'nombre' nombre,
    (i->>'cantidad')::integer unidades,(i->>'precio')::numeric precio,
    case when p.confirmado then (i->>'costo_unitario')::numeric else null end costo
    from pedidos p cross join lateral jsonb_array_elements(p.items) i
 ), productos as (
  select a.id,a.nombre,coalesce(c.nombre,a.categoria) categoria,a.activo,a.stock,a.precio,a.precio_descuento,a.oferta_activa,
   case when a.oferta_activa and a.precio_descuento is not null then a.precio_descuento else a.precio end vigente,
   k.costo_unitario,coalesce(k.umbral_stock,1) umbral
  from public.productos a left join public.categorias c on c.id=a.categoria left join public.producto_costos k on k.producto_id=a.id
 ), ventas_mes as (
  select mes,coalesce(sum(total) filter(where confirmado),0) ventas,count(*) filter(where confirmado) confirmados,count(*) filter(where estado='pendiente') pendientes,count(*) filter(where estado='cancelado') cancelados from pedidos group by mes
 ), costo_mes as (
  select mes,coalesce(sum((precio-costo)*unidades) filter(where confirmado and costo is not null),0) margen,
    coalesce(sum(precio*unidades) filter(where confirmado and costo is not null),0) ingreso_con_costo,
    coalesce(sum(unidades) filter(where confirmado and costo is null),0) unidades_sin_costo
  from detalle group by mes
 ), top as (
  select mes,coalesce(producto_id,'') producto_id,max(nombre) nombre,sum(unidades) unidades,sum(precio*unidades) ventas
   from detalle where confirmado group by mes,producto_id
 )
 select jsonb_build_object(
  'version',1,'generado',to_char(now() at time zone 'America/Lima','YYYY-MM-DD HH24:MI:SS'),
  'resumen',coalesce((select jsonb_agg(jsonb_build_array(v.mes,v.ventas,case when coalesce(c.unidades_sin_costo,0)>0 and coalesce(c.ingreso_con_costo,0)=0 then null else coalesce(c.margen,0) end,coalesce(c.ingreso_con_costo,0),coalesce(c.unidades_sin_costo,0),v.confirmados,v.pendientes,v.cancelados) order by v.mes desc) from ventas_mes v left join costo_mes c using(mes)),'[]'::jsonb),
  'pedidos',coalesce((select jsonb_agg(jsonb_build_array(id,to_char(creado at time zone 'America/Lima','YYYY-MM-DD HH24:MI:SS'),to_char(pagado_en at time zone 'America/Lima','YYYY-MM-DD HH24:MI:SS'),estado,metodo,total) order by creado desc,id) from pedidos),'[]'::jsonb),
  'detalle',coalesce((select jsonb_agg(jsonb_build_array(id,mes,estado,nombre,unidades,precio,costo,precio*unidades,case when costo is not null then (precio-costo)*unidades end) order by mes desc,id,nombre) from detalle),'[]'::jsonb),
  'inventario',coalesce((select jsonb_agg(jsonb_build_array(nombre,categoria,activo,stock,precio,precio_descuento,oferta_activa,vigente,costo_unitario,case when costo_unitario is not null then vigente-costo_unitario end,umbral,case when stock=0 then 'Agotado' when stock<=umbral then 'Stock bajo' else 'Disponible' end) order by categoria,nombre) from productos),'[]'::jsonb),
  'ranking',coalesce((select jsonb_agg(jsonb_build_array(mes,nombre,unidades,ventas) order by mes desc,unidades desc,ventas desc,nombre) from top),'[]'::jsonb),
  'alertas',coalesce((select jsonb_agg(jsonb_build_array(nombre,categoria,stock,umbral,case when stock=0 then 'Agotado' else 'Stock bajo' end) order by stock,nombre) from productos where activo and stock<=umbral),'[]'::jsonb),
  'totales',jsonb_build_array((select count(*) from productos where activo),(select coalesce(sum(stock),0) from productos where activo),(select count(*) from productos where activo and stock<=umbral),(select count(*) from pedidos),(select coalesce(sum(total),0) from pedidos where confirmado))
 ) into payload;
 return payload;
end $$;

revoke all on function lp_reports.admin_config(),lp_reports.admin_connect(text),lp_reports.admin_disconnect(),lp_reports.snapshot(text) from public,anon,authenticated;
grant execute on function lp_reports.admin_config(),lp_reports.admin_connect(text),lp_reports.admin_disconnect() to authenticated;
grant execute on function lp_reports.snapshot(text) to anon,authenticated;
-- Wrappers expuestos como RPC; las funciones privilegiadas permanecen en esquema privado.
create function public.admin_sheets_config() returns jsonb language sql security invoker set search_path='' as $$select lp_reports.admin_config()$$;
create function public.admin_sheets_connect(p_url text) returns jsonb language sql security invoker set search_path='' as $$select lp_reports.admin_connect(p_url)$$;
create function public.admin_sheets_disconnect() returns void language sql security invoker set search_path='' as $$select lp_reports.admin_disconnect()$$;
create function public.sheets_snapshot(p_token text) returns jsonb language sql security invoker set search_path='' as $$select lp_reports.snapshot(p_token)$$;
revoke all on function public.admin_sheets_config(),public.admin_sheets_connect(text),public.admin_sheets_disconnect(),public.sheets_snapshot(text) from public,anon,authenticated;
grant execute on function public.admin_sheets_config(),public.admin_sheets_connect(text),public.admin_sheets_disconnect() to authenticated;
grant execute on function public.sheets_snapshot(text) to anon,authenticated;
commit;
