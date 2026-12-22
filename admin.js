'use strict';
const $=id=>document.getElementById(id), C=LPAdmin;
const LIVE_HOSTS=new Set(['luxepoint-usa.pages.dev','davor-byte.github.io']);
const permitReal=LIVE_HOSTS.has(location.hostname);
let token=null,demo=false,productos=[],categorias=[],costos=new Map(),pedidoDemo=[],pagina=0,editOriginal=null,pendingPhoto=null,photoUrl=null,revisionFoto=0,ocupado=false,reporte=null,seleccion=new Set();
function el(tag,text,cls){const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;}
function aviso(t){$('mensaje').textContent=t;}
function pathQuery(path,params){return path+'?'+new URLSearchParams(params);}
function authHeaders(t){return {apikey:SUPABASE_KEY,...(t?{Authorization:'Bearer '+t}:{})};}
async function request(path,opts={},auth=token){
 if(!permitReal||demo)throw Error('Demostración: escritura real deshabilitada.');
 const res=await fetch(SUPABASE_URL+path,{cache:'no-store',...opts,headers:{...authHeaders(auth),'Content-Type':'application/json',...opts.headers}});
 const text=await res.text();let data=null;try{data=text?JSON.parse(text):null;}catch{throw Error('Respuesta inválida del servidor.');}
 if(!res.ok)throw Error(data?.message||data?.msg||data?.error_description||data?.error||'Error HTTP '+res.status);
 return data;
}
async function seguro(fn){if(ocupado)return;ocupado=true;try{await fn();}catch(e){aviso(e.message||'Error inesperado');}finally{ocupado=false;}}
function assertAdmin(){if(!token&&!demo)throw Error('Inicia sesión.');}
function limpiarFoto(){revisionFoto++;pendingPhoto=null;if(photoUrl)URL.revokeObjectURL(photoUrl);photoUrl=null;$('form-producto').querySelector('button[type="submit"],button:not([type])').disabled=false;$('foto').value='';$('foto-info').textContent='Se reduce automáticamente antes de subirla.';}
function cerrarEditor(){limpiarFoto();editOriginal=null;$('form-producto').hidden=true;}
function cerrar(){limpiarHoja();token=null;demo=false;productos=[];categorias=[];costos.clear();pedidoDemo=[];seleccion.clear();reporte=null;pagina=0;cerrarEditor();$('panel').hidden=true;$('login').hidden=false;$('lista-productos').replaceChildren();$('lista-pedidos').replaceChildren();$('alertas-stock').replaceChildren();$('ranking').replaceChildren();$('form-login').reset();$('filtrar-pedidos').value='';$('buscar').value='';$('filtrar-stock').value='';$('exportar-pedidos').disabled=true;}
if(!permitReal){$('form-login').hidden=true;$('login-info').textContent='Vista previa aislada. Puedes probar todas las herramientas con datos de ejemplo sin modificar el inventario real.';}
$('form-login').onsubmit=e=>{e.preventDefault();seguro(async()=>{try{if(!permitReal)throw Error('Acceso real deshabilitado en esta vista previa.');const data=await request('/auth/v1/token?grant_type=password',{method:'POST',body:JSON.stringify({email:$('email').value.trim(),password:$('password').value})},null);token=data.access_token;const admin=await request('/rest/v1/administradores?select=user_id');if(!admin?.length)throw Error('La cuenta no está autorizada como administradora.');$('password').value='';await abrir();aviso('Sesión iniciada.');}catch(e){cerrar();throw e;}});};
$('demo').onclick=()=>seguro(async()=>{demo=true;crearDemo();await abrir();aviso('Demostración activa: todos los cambios son temporales.');});
$('salir').onclick=()=>seguro(async()=>{try{if(token&&!demo)await request('/auth/v1/logout',{method:'POST'});}finally{cerrar();aviso('Sesión cerrada.');}});
async function abrir(){$('login').hidden=true;$('panel').hidden=false;$('modo').textContent=demo?'MODO DEMO · Datos de ejemplo, no se guardan cambios reales.':'Sesión privada · Inventario real';await cargar();await cargarConfiguracionHoja();}
$('refrescar').onclick=()=>seguro(async()=>{await cargar();await cargarConfiguracionHoja();aviso('Datos actualizados.');});
const umbral=p=>Number(costos.get(p.id)?.umbral_stock??1);
const costo=p=>costos.get(p.id)?.costo_unitario??null;
function bajo(p){return p.activo&&Number(p.stock)<=umbral(p);}
function paginaDatos(table,select,params={}){return (async()=>{const rows=[];for(let offset=0;;offset+=500){const result=await request(pathQuery('/rest/v1/'+table,{select,...params,limit:500,offset}));if(!Array.isArray(result))throw Error('Respuesta inválida.');rows.push(...result);if(result.length<500)return rows;if(offset>=19500)throw Error('Demasiados registros. Reduce el periodo.');}})();}
async function cargar(){assertAdmin();if(!demo){const [cat,prod,cost]=await Promise.all([paginaDatos('categorias','id,nombre',{order:'orden.asc,id.asc'}),paginaDatos('productos','*',{order:'orden.asc,nombre.asc,id.asc'}),paginaDatos('producto_costos','producto_id,costo_unitario,umbral_stock',{order:'producto_id.asc'})]);categorias=cat;productos=prod;costos=new Map(cost.map(c=>[c.producto_id,c]));}
 seleccion=new Set([...seleccion].filter(id=>productos.some(p=>p.id===id)));
 for(const id of ['categoria','filtrar-categoria']){const sel=$(id),old=sel.value;sel.replaceChildren();if(id==='filtrar-categoria'){const opt=el('option','Todas');opt.value='';sel.append(opt);}for(const c of categorias){const opt=el('option',c.nombre);opt.value=c.id;sel.append(opt);}if([...sel.options].some(o=>o.value===old))sel.value=old;}
 mostrarProductos();await cargarPedidos();await cargarReporte();}
function visible(){const q=$('buscar').value.trim().toLocaleLowerCase('es'),cat=$('filtrar-categoria').value,stock=$('filtrar-stock').value;return productos.filter(p=>p.nombre.toLocaleLowerCase('es').includes(q)&&(!cat||p.categoria===cat)&&(!stock||(stock==='bajo'?bajo(p):Number(p.stock)===0)));}
function mostrarSeleccion(){const list=visible();$('seleccion').textContent=seleccion.size+' seleccionados';$('aplicar-lote').disabled=seleccion.size===0;$('seleccionar').checked=list.length>0&&list.every(p=>seleccion.has(p.id));$('seleccionar').indeterminate=list.some(p=>seleccion.has(p.id))&&!$('seleccionar').checked;}
/* Resumen acotado: conserva todas las alertas en el filtro de inventario. */
const LIMITE_ALERTAS=4;
function mostrarAlertasStock(activos){
 const faltan=activos.filter(bajo).sort((a,b)=>Number(a.stock)-Number(b.stock)||a.nombre.localeCompare(b.nombre,'es',{sensitivity:'base'}));
 $('kpi-stock').textContent=faltan.length;
 const alerts=$('alertas-stock');alerts.replaceChildren();
 const agotados=faltan.filter(p=>Number(p.stock)===0).length;
 const resumen=el('div',null,'stock-summary');
 for(const [titulo,cantidad,clase] of [['Agotados',agotados,'stock-out'],['Stock bajo',faltan.length-agotados,'stock-low']]){
  const bloque=el('div',null,'stock-counter '+clase);
  bloque.append(el('span',titulo),el('strong',cantidad));
  resumen.append(bloque);
 }
 alerts.append(resumen);
 if(!faltan.length){alerts.append(el('p','Sin alertas de stock.','stock-empty'));return;}
 const lista=el('ul',null,'stock-preview');
 for(const p of faltan.slice(0,LIMITE_ALERTAS)){
  const cantidad=Number(p.stock),r=el('li',null,'stock-preview-row');
  r.append(el('span',p.nombre,'stock-name'),el('span',cantidad===0?'Agotado':cantidad+' unid.','pill '+(cantidad===0?'stock-out':'warn')));
  lista.append(r);
 }
 alerts.append(lista);
 const pie=el('div',null,'stock-footer');
 if(faltan.length>LIMITE_ALERTAS)pie.append(el('span','Mostrando '+LIMITE_ALERTAS+' de '+faltan.length+' alertas','muted'));
 const boton=el('button','Ver alertas en inventario','secondary stock-link');
 boton.type='button';
 boton.onclick=()=>{
  $('buscar').value='';$('filtrar-categoria').value='';$('filtrar-stock').value='bajo';
  mostrarProductos();
  $('titulo-inventario').focus({preventScroll:true});
  $('inventario').scrollIntoView({behavior:'smooth',block:'start'});
 };
 pie.append(boton);alerts.append(pie);
}
function mostrarProductos(){const activos=productos.filter(p=>p.activo);$('kpi-productos').textContent=activos.length;$('kpi-ofertas').textContent=activos.filter(p=>p.oferta_activa).length;mostrarAlertasStock(activos);
 $('resumen').textContent=productos.length+' productos · '+productos.reduce((s,p)=>s+Number(p.stock),0)+' unidades';const root=$('lista-productos');root.replaceChildren();const list=visible();if(!list.length)root.append(el('p','No se encontraron productos.','muted'));for(const p of list){const row=el('div',null,'producto'),check=el('input');check.type='checkbox';check.checked=seleccion.has(p.id);check.setAttribute('aria-label','Seleccionar '+p.nombre);check.onchange=()=>{if(check.checked)seleccion.add(p.id);else seleccion.delete(p.id);mostrarSeleccion();};const img=el('img');img.src=demo&&p.imagen?.startsWith('blob:')?p.imagen:imagenSegura(p.imagen);img.alt='';img.loading='lazy';img.decoding='async';img.width=62;img.height=62;img.onerror=()=>{img.onerror=null;img.src='img/luxepoint.png';};const info=el('div');info.append(el('strong',p.nombre),el('p',C.money(p.precio)+(p.oferta_activa?' → '+C.money(p.precio_descuento):'')+' · '+(C.conocido(costo(p))?'Costo '+C.money(costo(p)):'Costo sin registrar'),'muted'),el('span',p.stock+' unid.'+(p.activo?'':' · Oculto'),'pill '+(bajo(p)?'warn':'neutral')));const b=el('button','Editar','secondary');b.onclick=()=>editar(p);row.append(check,img,info,b);root.append(row);}mostrarSeleccion();}
$('buscar').oninput=mostrarProductos;$('filtrar-categoria').onchange=mostrarProductos;$('filtrar-stock').onchange=mostrarProductos;$('seleccionar').onchange=()=>{for(const p of visible()){if($('seleccionar').checked)seleccion.add(p.id);else seleccion.delete(p.id);}mostrarProductos();};
$('aplicar-lote').onclick=()=>seguro(async()=>{assertAdmin();for(const id of ['lote-precio','lote-oferta'])if(!$(id).checkValidity())throw Error('Revisa los importes.');const cambios=C.lote(productos,seleccion,$('lote-precio').value,$('lote-oferta').value,$('lote-accion').value);if(!confirm('¿Aplicar los nuevos precios/ofertas a '+cambios.length+' productos seleccionados?'))return;if(demo){for(const p of productos){const c=cambios.find(x=>x.id===p.id);if(c)Object.assign(p,{precio:c.precio,precio_descuento:c.precio_descuento,oferta_activa:c.oferta_activa});}}else await request('/rest/v1/rpc/admin_precios_lote',{method:'POST',body:JSON.stringify({cambios})});seleccion.clear();$('lote-precio').value=$('lote-oferta').value='';$('lote-accion').value='igual';await cargar();aviso(cambios.length+' productos actualizados.');});
$('nuevo').onclick=()=>editar(null);$('cancelar-editor').onclick=cerrarEditor;
function editar(p){limpiarFoto();editOriginal=p?{...p}:null;$('titulo-editor').textContent=p?'Editar producto':'Nuevo producto';for(const k of ['nombre','categoria','precio','stock','precio_descuento','imagen','etiqueta','orden','descripcion'])$(k).value=p?.[k]??({stock:0,orden:1000,categoria:categorias[0]?.id||''}[k]??'');$('costo').value=p?costo(p)??'':'';$('umbral').value=p?umbral(p):1;$('oferta_activa').checked=p?.oferta_activa??false;$('activo').checked=p?.activo??true;$('form-producto').hidden=false;actualizarPreview();margenEditor();$('form-producto').scrollIntoView({behavior:'smooth'});}
function margenEditor(){const p={precio:$('precio').value,precio_descuento:$('precio_descuento').value,oferta_activa:$('oferta_activa').checked};const n=C.efectivo(p);$('margen-editor').textContent=C.conocido($('costo').value)&&n>0?C.money(n-Number($('costo').value)):'—';}
for(const k of ['precio','precio_descuento','oferta_activa','costo'])$(k).addEventListener('input',margenEditor);
function actualizarPreview(){const img=$('preview-imagen'),src=photoUrl||$('imagen').value.trim();img.hidden=!src;if(src){img.src=photoUrl||(demo&&src.startsWith('blob:')?src:imagenSegura(src));img.onerror=()=>{img.onerror=null;img.src='img/luxepoint.png';};}else img.removeAttribute('src');}
$('imagen').onchange=()=>{limpiarFoto();actualizarPreview();};
async function reducirFoto(file){if(!file||!file.type.startsWith('image/'))throw Error('Selecciona una fotografía válida.');if(file.size>20*1024*1024)throw Error('La imagen supera 20 MB.');const url=URL.createObjectURL(file);try{const im=new Image();im.src=url;await im.decode();if(im.naturalWidth*im.naturalHeight>100000000)throw Error('La imagen es demasiado grande.');const scale=Math.min(1,1200/Math.max(im.naturalWidth,im.naturalHeight)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(im.naturalWidth*scale));canvas.height=Math.max(1,Math.round(im.naturalHeight*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(im,0,0,canvas.width,canvas.height);const blob=await new Promise((res,rej)=>canvas.toBlob(b=>b?res(b):rej(Error('No se pudo comprimir la fotografía.')),'image/webp',.82));if(!['image/webp','image/png'].includes(blob.type)||blob.size>2*1024*1024)throw Error('La fotografía sigue siendo demasiado grande.');return blob;}finally{URL.revokeObjectURL(url);}}
$('foto').onchange=async()=>{const file=$('foto').files[0];if(!file)return;const rev=++revisionFoto;pendingPhoto=null;if(photoUrl)URL.revokeObjectURL(photoUrl);photoUrl=null;$('foto-info').textContent='Comprimiendo…';$('form-producto').querySelector('button[type="submit"],button:not([type])').disabled=true;try{const blob=await reducirFoto(file);if(rev!==revisionFoto)return;pendingPhoto=blob;photoUrl=URL.createObjectURL(blob);$('foto-info').textContent='Lista para guardar · '+Math.round(blob.size/1024)+' KB (original '+Math.round(file.size/1024)+' KB)';actualizarPreview();}catch(e){if(rev===revisionFoto){$('foto-info').textContent=e.message+' Usa JPEG, PNG o WebP.';$('foto').value='';actualizarPreview();}}finally{if(rev===revisionFoto)$('form-producto').querySelector('button[type="submit"],button:not([type])').disabled=false;}};
async function subirFoto(blob){if(demo)return URL.createObjectURL(blob);assertAdmin();const path='catalogo/'+crypto.randomUUID()+'.'+(blob.type==='image/webp'?'webp':'png');await request('/storage/v1/object/productos-fotos/'+path,{method:'POST',headers:{'Content-Type':blob.type,'cache-control':'max-age=31536000','x-upsert':'false'},body:blob});return SUPABASE_URL+'/storage/v1/object/public/productos-fotos/'+path;}
$('form-producto').onsubmit=e=>{e.preventDefault();seguro(async()=>{assertAdmin();const p={};for(const k of ['nombre','categoria','imagen','etiqueta','descripcion'])p[k]=$(k).value.trim();for(const k of ['precio','stock','orden'])p[k]=Number($(k).value);p.precio_descuento=$('precio_descuento').value===''?null:Number($('precio_descuento').value);p.oferta_activa=$('oferta_activa').checked;p.activo=$('activo').checked;C.precios(p);const cv=$('costo').value===''?null:Number($('costo').value),uv=Number($('umbral').value);if(!p.nombre||!Number.isInteger(p.stock)||p.stock<0||!Number.isInteger(uv)||uv<0||cv!==null&&!C.conocido(cv))throw Error('Revisa nombre, costo, stock y umbral.');if(pendingPhoto)p.imagen=await subirFoto(pendingPhoto);if(!p.imagen.startsWith('img/')&&!p.imagen.startsWith('https://')&&!(demo&&p.imagen.startsWith('blob:')))throw Error('Selecciona una fotografía o indica una ruta img/ o URL HTTPS.');if(demo){const id=editOriginal?.id||crypto.randomUUID();const index=productos.findIndex(x=>x.id===id);if(index<0)productos.push({...p,id});else productos[index]={...p,id};costos.set(id,{producto_id:id,costo_unitario:cv,umbral_stock:uv});}else await request('/rest/v1/rpc/admin_guardar_producto',{method:'POST',body:JSON.stringify({datos:p,producto:editOriginal?.id??null,anterior:editOriginal,costo:cv,umbral:uv})});cerrarEditor();await cargar();aviso('Producto y datos de adquisición guardados.');});};
function limpiarReporte(){reporte=null;$('exportar-pedidos').disabled=true;for(const id of ['kpi-ventas','kpi-ganancia','kpi-pendientes'])$(id).textContent='—';$('ranking').replaceChildren();}
async function cargarReporte(){limpiarReporte();const mes=$('mes-reporte').value,[desde,hasta]=C.limitesMes(mes);const rows=demo?pedidoDemo.filter(p=>p.creado>=desde&&p.creado<hasta):await paginaDatos('pedidos','id,creado,estado,items,total,metodo,pagado_en',{creado:'gte.'+desde,and:'(creado.lt.'+hasta+')',order:'creado.asc,id.asc'});const r=C.resumen(rows);reporte={mes,rows,r};$('kpi-ventas').textContent=C.money(r.ventas);$('kpi-ganancia').textContent=r.faltantes&&r.ingresosConCosto===0?'Sin datos':C.money(r.bruto);$('kpi-pendientes').textContent=r.pendientes;$('estado-reporte').textContent=rows.length+' pedidos creados en '+mes+' · '+r.confirmados+' confirmados. '+(r.faltantes?'Margen parcial: '+r.faltantes+' unidades sin costo histórico. ':'')+'Margen bruto antes de envío, comisiones e impuestos. ';$('exportar-pedidos').disabled=false;const root=$('ranking');if(!r.top.length)root.append(el('p','Aún no hay ventas confirmadas en este periodo.','muted'));for(const i of r.top.slice(0,10)){const item=el('div',null,'mini-row');item.append(el('span',i.nombre),el('strong',i.unidades+' · '+C.money(i.ventas)));root.append(item);}}
$('mes-reporte').value=C.mesPeru();$('mes-reporte').onchange=()=>seguro(cargarReporte);$('consultar-reporte').onclick=()=>seguro(cargarReporte);
async function cargarPedidos(){const estado=$('filtrar-pedidos').value;const rows=demo?pedidoDemo.filter(p=>!estado||p.estado===estado).sort((a,b)=>b.creado.localeCompare(a.creado)).slice(pagina*50,pagina*50+51):await request(pathQuery('/rest/v1/pedidos',{select:'id,creado,estado,items,total,metodo,pagado_en',order:'creado.desc,id.desc',limit:51,offset:pagina*50,...(estado?{estado:'eq.'+estado}:{})}));$('pedidos-pagina').textContent='Página '+(pagina+1);$('pedidos-anterior').disabled=pagina===0;$('pedidos-siguiente').disabled=rows.length<51;const root=$('lista-pedidos');root.replaceChildren();if(!rows.length)root.append(el('p','No hay pedidos para este filtro.','muted'));for(const p of rows.slice(0,50)){const a=el('article',null,'pedido'),head=el('div',null,'section-title');head.append(el('strong','Pedido '+p.id.slice(0,8)),el('span',p.estado,'pill '+(p.estado==='pendiente'?'warn':'neutral')));a.append(head,el('p',p.id,'muted'),el('p',new Date(p.creado).toLocaleString('es-PE',{timeZone:'America/Lima'})+' · '+p.metodo+' · '+C.money(p.total)));for(const i of p.items)a.append(el('p',i.nombre+' × '+i.cantidad+' — '+C.money(i.precio*i.cantidad),'muted'));const actions=el('div',null,'actions');for(const nuevo of C.estados[p.estado]||[]){const b=el('button','Marcar '+nuevo,nuevo==='cancelado'?'secondary':'');b.onclick=()=>{if(!confirm('¿Cambiar el pedido a '+nuevo+'?'+(nuevo==='pagado'?' Se descontará el stock.':'')))return;seguro(async()=>{if(demo){if(nuevo==='pagado'){for(const i of p.items){const pr=productos.find(x=>x.id===i.id);if(!pr||pr.stock<i.cantidad)throw Error('Stock insuficiente.');}for(const i of p.items){const pr=productos.find(x=>x.id===i.id);pr.stock-=i.cantidad;i.costo_unitario=costo(pr);}p.pagado_en=new Date().toISOString();}p.estado=nuevo;}else{const result=await request(pathQuery('/rest/v1/pedidos',{id:'eq.'+p.id,estado:'eq.'+p.estado}),{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({estado:nuevo})});if(!result?.length)throw Error('El pedido cambió. Actualiza.');}pagina=0;await cargar();aviso('Estado del pedido actualizado.');});};actions.append(b);}a.append(actions);root.append(a);}}
$('filtrar-pedidos').onchange=()=>seguro(async()=>{pagina=0;await cargarPedidos();});$('pedidos-anterior').onclick=()=>seguro(async()=>{pagina=Math.max(0,pagina-1);await cargarPedidos();});$('pedidos-siguiente').onclick=()=>seguro(async()=>{pagina++;await cargarPedidos();});
function descargar(nombre,sheets){assertAdmin();const blob=new Blob([LPXlsx(sheets)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download=(demo?'DEMO-':'')+nombre;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}
const inventory=()=>[['Producto','Categoría','Precio normal PEN','Oferta PEN','Oferta activa','Stock','Umbral','Costo unitario PEN','Margen estimado PEN','Visible'],...productos.map(p=>[p.nombre,p.categoria,Number(p.precio),p.precio_descuento===null?'':Number(p.precio_descuento),p.oferta_activa?'Sí':'No',Number(p.stock),umbral(p),costo(p)===null?'':Number(costo(p)),C.conocido(costo(p))?Math.round((C.efectivo(p)-Number(costo(p)))*100)/100:'',p.activo?'Sí':'No'])];
$('exportar-inventario').onclick=()=>seguro(()=>descargar('LuxePoint-inventario.xlsx',[{name:'Inventario',rows:inventory()}]));
$('exportar-pedidos').onclick=()=>seguro(()=>{if(!reporte||reporte.mes!==$('mes-reporte').value)throw Error('Actualiza el reporte.');const {mes,rows,r}=reporte;descargar('LuxePoint-ventas-'+mes+'.xlsx',[{name:'Resumen',rows:[['Mes de creación',mes],['Ventas confirmadas PEN',r.ventas],['Margen bruto conocido PEN',r.bruto],['Ingresos con costo conocido PEN',r.ingresosConCosto],['Unidades sin costo histórico',r.faltantes],['Pedidos confirmados',r.confirmados],['Pendientes',r.pendientes],['Nota','Margen parcial si faltan costos; no incluye envío, impuestos ni comisiones.']]},{name:'Pedidos',rows:[['Referencia','Creado UTC','Pagado UTC','Estado','Método','Total PEN'],...rows.map(p=>[p.id,p.creado,p.pagado_en??'',p.estado,p.metodo,Number(p.total)])]},{name:'Detalle',rows:[['Pedido','Estado','Producto','Unidades','Precio PEN','Costo histórico PEN','Subtotal PEN','Margen bruto PEN'],...rows.flatMap(p=>p.items.map(i=>[p.id,p.estado,i.nombre,Number(i.cantidad),Number(i.precio),C.conocido(i.costo_unitario)?Number(i.costo_unitario):'',Number(i.cantidad)*Number(i.precio),C.conocido(i.costo_unitario)?Math.round((Number(i.precio)-Number(i.costo_unitario))*Number(i.cantidad)*100)/100:'']))]},{name:'Más vendidos',rows:[['Producto','Unidades','Ventas PEN'],...r.top.map(i=>[i.nombre,i.unidades,i.ventas])]},{name:'Inventario actual',rows:inventory()}]);});
function crearDemo(){categorias=[{id:'relojes',nombre:'Relojes'},{id:'ropa',nombre:'Ropa'},{id:'carteras',nombre:'Carteras'}];const base=[['Set Polo Gold','relojes',169,129,2,82,'img/relojes/relol_con_cruz.jpeg'],['Polera Calvin Klein','ropa',149,89,1,55,'img/poleras/calvin-klein-m.webp'],['Pantalón GAP','ropa',239,189,0,115,'img/ropa/pantalon-gap-m.webp'],['Kipling Soft Sand','carteras',259,229,5,null,'img/carteras/kipling-minta-l-up-b-soft-sand.webp']];productos=base.map((v,i)=>({id:'demo-producto-'+i,nombre:v[0],categoria:v[1],precio:v[2],precio_descuento:v[3],stock:v[4],imagen:v[6],activo:true,oferta_activa:true,orden:i,etiqueta:'',descripcion:''}));costos=new Map(productos.map((p,i)=>[p.id,{costo_unitario:base[i][5],umbral_stock:1}]));const mes=C.mesPeru(),[desde]=C.limitesMes(mes);pedidoDemo=[{id:'demo-pedido-001',creado:desde,pagado_en:desde,estado:'entregado',metodo:'Yape/Plin',total:258,items:[{id:productos[0].id,nombre:productos[0].nombre,cantidad:2,precio:129,costo_unitario:82}]},{id:'demo-pedido-002',creado:desde,pagado_en:desde,estado:'pagado',metodo:'Transferencia',total:229,items:[{id:productos[3].id,nombre:productos[3].nombre,cantidad:1,precio:229,costo_unitario:null}]},{id:'demo-pedido-003',creado:desde,estado:'pendiente',metodo:'Yape/Plin',total:89,items:[{id:productos[1].id,nombre:productos[1].nombre,cantidad:1,precio:89}]}];}


let hojaActiva=false;
function limpiarHoja(){
 hojaActiva=false;const s=$('sheets-secret');if(s)s.value='';
 $('sheets-secret-section').hidden=true;$('sheets-config').hidden=true;$('sheets-open').hidden=true;$('sheets-open').removeAttribute('href');$('sheets-url').value='';$('sheets-status').textContent='Comprobando conexión…';
}
function urlHoja(value){let u;try{u=new URL(value.trim());}catch{throw Error('Pega el enlace de una hoja válida de Google.');}
 const m=u.pathname.match(/^\/spreadsheets\/d\/([A-Za-z0-9_-]{10,100})(?:\/edit)?\/?$/);
 if(u.origin!=='https://docs.google.com'||!m||u.username||u.password)throw Error('Pega el enlace de una hoja válida de Google.');
 return 'https://docs.google.com/spreadsheets/d/'+m[1]+'/edit';
}
async function cargarConfiguracionHoja(){
 if(demo){limpiarHoja();$('sheets-status').textContent='La conexión real a Google Sheets no está disponible en la demostración.';$('sheets-refresh').disabled=true;return;}
 if(!token||!permitReal)return;
 $('sheets-refresh').disabled=false;
 try{
  const cfg=await request('/rest/v1/rpc/admin_sheets_config',{method:'POST',body:'{}'});
  hojaActiva=Boolean(cfg?.activa);$('sheets-config').hidden=false;$('sheets-disconnect').hidden=!hojaActiva;
  $('sheets-open').hidden=!cfg?.url;$('sheets-connect').textContent=hojaActiva?'Regenerar clave de conexión':'Generar clave de conexión';
  if(cfg?.url){const url=urlHoja(cfg.url);$('sheets-open').href=url;$('sheets-url').value=url;}
  else{$('sheets-open').removeAttribute('href');}
  $('sheets-status').textContent=hojaActiva?(cfg.ultima_consulta?'Conectada · Última consulta a Supabase: '+new Date(cfg.ultima_consulta).toLocaleString('es-PE',{timeZone:'America/Lima'})+' (Perú). Consulta la última actualización de la hoja en su Dashboard.':'Clave generada · Pendiente de configurar y ejecutar Google Apps Script.'):'Sin conexión configurada. Mantén la hoja privada.';
 }catch{limpiarHoja();$('sheets-status').textContent='Conexión a reportes no disponible. Puedes seguir descargando Excel.';}
}
$('sheets-refresh').onclick=()=>seguro(cargarConfiguracionHoja);
$('sheets-connect').onclick=()=>seguro(async()=>{
 assertAdmin();if(demo)throw Error('No disponible en demo.');const url=urlHoja($('sheets-url').value);
 if(hojaActiva&&!confirm('Al generar otra clave, la anterior dejará de funcionar. ¿Continuar?'))return;
 const cfg=await request('/rest/v1/rpc/admin_sheets_connect',{method:'POST',body:JSON.stringify({p_url:url})});
 if(!cfg?.token)throw Error('No se generó la clave.');$('sheets-secret').value=cfg.token;$('sheets-secret-section').hidden=false;
 await cargarConfiguracionHoja();aviso('Clave exclusiva de reportes generada. Copia la clave a tu Apps Script.');
});
$('sheets-copy').onclick=()=>seguro(async()=>{const s=$('sheets-secret');if(!s.value)throw Error('No hay clave visible.');await navigator.clipboard.writeText(s.value);aviso('Clave copiada. Pégala únicamente en Google Apps Script.');});
$('sheets-hide').onclick=()=>{$('sheets-secret').value='';$('sheets-secret-section').hidden=true;};
$('sheets-disconnect').onclick=()=>seguro(async()=>{
 assertAdmin();if(demo||!confirm('La hoja dejará de recibir datos. Los datos ya exportados se conservarán en Google Sheets. ¿Desconectar?'))return;
 await request('/rest/v1/rpc/admin_sheets_disconnect',{method:'POST',body:'{}'});limpiarHoja();await cargarConfiguracionHoja();aviso('Conexión revocada.');
});
