
const NUMERO_WHATSAPP='51978398707';
const $=id=>document.getElementById(id);
const money=n=>'S/. '+Number(n).toFixed(2);
let carrito=[];
try{const saved=JSON.parse(localStorage.getItem('luxepoint_carrito'));if(Array.isArray(saved))carrito=saved.filter(x=>x&&Number.isInteger(x.cantidad)&&x.cantidad>0);}catch{}
let catalogo=[], listo=false, categoriaActual='todos', enviando=false;
let favoritos=new Set();try{const a=JSON.parse(localStorage.getItem('luxepoint_favoritos'));if(Array.isArray(a))favoritos=new Set(a.filter(x=>typeof x==='string'));}catch{}
function guardarFavoritos(){try{localStorage.setItem('luxepoint_favoritos',JSON.stringify([...favoritos]));}catch{}}
function normalizar(s){return String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();}
function porcentajeOferta(p){return p.oferta_activa?Math.max(0,Math.floor((Number(p.precio)-precioVenta(p))*100/Number(p.precio)+1e-9)):0;}
function coincideProducto(p,cat,consulta,max,solo,preferidos){
 const coincideCategoria=cat==='todos'||(cat==='ofertas'?p.oferta_activa:cat==='favoritos'?preferidos.has(p.id):p.categoria===cat);
 const texto=normalizar([p.nombre,p.descripcion,p.etiqueta,nombresCategorias[p.categoria]].join(' '));
 return coincideCategoria&&normalizar(consulta).split(/\s+/).every(t=>texto.includes(t))&&(max===null||precioVenta(p)<=max)&&(!solo||Number(p.stock)>0);
}
function compararProductos(a,b,orden){switch(orden){case 'precio-asc':return precioVenta(a)-precioVenta(b);case 'precio-desc':return precioVenta(b)-precioVenta(a);case 'descuento':return porcentajeOferta(b)-porcentajeOferta(a);case 'nombre':return a.nombre.localeCompare(b.nombre,'es');default:return 0;}}
function alternarFavorito(id){favoritos.has(id)?favoritos.delete(id):favoritos.add(id);guardarFavoritos();document.querySelectorAll('.btn-favorito').forEach(b=>{if(b.dataset.id===id)actualizarFavorito(b,id);});aplicarFiltroCategoria();}
function actualizarFavorito(b,id){const si=favoritos.has(id);b.textContent=si?'♥':'♡';b.setAttribute('aria-pressed',String(si));b.setAttribute('aria-label',si?'Quitar de favoritos':'Guardar en favoritos');}
function crearPrecio(p){const el=nodo('p','precio');if(p.oferta_activa){el.append(nodo('del','precio-original',money(p.precio)),nodo('span','precio-oferta',money(precioVenta(p))));const pct=porcentajeOferta(p);if(pct>0)el.append(nodo('span','etiqueta-oferta','-'+pct+'%'));}else el.textContent=money(p.precio);return el;}
function cargarFoto(img,src){img.onerror=()=>{img.onerror=null;img.dataset.fotoPendiente='1';img.src='img/luxepoint.png';};img.onload=()=>{if(img.src===new URL('img/luxepoint.png',location.href).href&&img.dataset.fotoOriginal!==img.src)return;delete img.dataset.fotoPendiente;};img.src=src;}
function crearImagen(p){const img=nodo('img');img.alt=p.nombre;img.loading='lazy';img.decoding='async';img.dataset.fotoOriginal=imagenSegura(p.imagen);cargarFoto(img,img.dataset.fotoOriginal);return img;}
function reintentarFotos(){for(const img of document.querySelectorAll('img[data-foto-pendiente="1"]')){if(!img.dataset.fotoOriginal)continue;const u=new URL(img.dataset.fotoOriginal,location.href);u.searchParams.set('_lpimg',String(Date.now()));cargarFoto(img,u.href);}}
function abrirDetalle(id){const p=catalogo.find(x=>x.id===id);const dialog=$('detalle-producto'),root=$('detalle-contenido');if(!p||!dialog||!root)return;dialog.dataset.productoId=id;
 const imagen=crearImagen(p);imagen.className='detalle-foto';const info=nodo('div','detalle-info');const titulo=nodo('h2',null,p.nombre);titulo.id='detalle-titulo';info.append(nodo('p','producto-categoria',nombresCategorias[p.categoria]||p.categoria),titulo,crearPrecio(p),nodo('p',null,p.descripcion||'Consulta con nosotros para conocer más detalles de este producto.'),nodo('p','stock',Number(p.stock)>0?'Disponibles: '+p.stock+' u.':'Agotado'));
 const agregar=nodo('button','btn-add-cart',Number(p.stock)>0?'Añadir al carrito':'Agotado');agregar.type='button';agregar.disabled=Number(p.stock)<=0;agregar.onclick=()=>{dialog.close();agregarAlCarrito(id);};info.append(agregar);
 const compartir=nodo('button','btn-detalle','Compartir producto');compartir.type='button';compartir.onclick=async()=>{const url=new URL(location.href);url.search='';url.hash='';url.searchParams.set('producto',id);try{if(navigator.share)await navigator.share({title:p.nombre,url:url.href});else if(navigator.clipboard){await navigator.clipboard.writeText(url.href);compartir.textContent='Enlace copiado';}else prompt('Copia el enlace',url.href);}catch(e){if(e.name!=='AbortError')prompt('Copia el enlace',url.href);}};info.append(compartir);root.replaceChildren(imagen,info);if(!dialog.open)dialog.showModal();}
function iniciarHerramientas(){for(const id of ['buscar-catalogo','max-precio'])$(id)?.addEventListener('input',aplicarFiltroCategoria);for(const id of ['orden-catalogo','solo-stock'])$(id)?.addEventListener('change',aplicarFiltroCategoria);$('limpiar-filtros')?.addEventListener('click',()=>{restablecerFiltros();aplicarFiltroCategoria();});const dialog=$('detalle-producto');dialog?.addEventListener('close',()=>document.dispatchEvent(new Event('luxepoint:modalcerrado')));dialog?.querySelector('.detalle-cerrar')?.addEventListener('click',()=>dialog.close());dialog?.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});}
function restablecerFiltros(){for(const id of ['buscar-catalogo','max-precio'])if($(id))$(id).value='';if($('orden-catalogo'))$('orden-catalogo').value='original';if($('solo-stock'))$('solo-stock').checked=false;}

function nodo(tag,clase,text){const e=document.createElement(tag);if(clase)e.className=clase;if(text!=null)e.textContent=text;return e;}
function precioVenta(p){return Number(p.oferta_activa?p.precio_descuento:p.precio);}
function guardar(){try{localStorage.setItem('luxepoint_carrito',JSON.stringify(carrito));}catch{} actualizarCarritoUI();}
function mostrarModal(id,activo){$(id)?.classList.toggle('active',activo);if(!activo)document.dispatchEvent(new Event('luxepoint:modalcerrado'));}
const nombresCategorias={todos:'Catálogo Luxepoint',carteras:'Carteras',perfumes:'Perfumes Hombre',perfumes_mujer:'Perfumes Mujer',relojes:'Relojes',termos:'Termos',zapatillas:'Zapatillas',ropa:'Ropa',ofertas:'Ofertas especiales',favoritos:'Mis favoritos'};
function aplicarFiltroCategoria(){
 const seccion=$('novedades'),grid=$('contenedor-productos');if(!seccion||!grid)return;
 const titulo=seccion.querySelector('.section-title');if(titulo)titulo.textContent=nombresCategorias[categoriaActual]||nombresCategorias.todos;
 const consulta=$('buscar-catalogo')?.value||'',limite=$('max-precio')?.value||'',max=limite!==''&&Number.isFinite(Number(limite))?Number(limite):null,solo=!!$('solo-stock')?.checked,orden=$('orden-catalogo')?.value||'original';
 const ordenados=[...catalogo].sort((a,b)=>compararProductos(a,b,orden));const cards=new Map([...grid.querySelectorAll('.producto-card')].map(c=>[c.dataset.id,c]));
 let visibles=0;for(const p of ordenados){const c=cards.get(p.id);if(!c)continue;c.hidden=!coincideProducto(p,categoriaActual,consulta,max,solo,favoritos);c.style.display=c.hidden?'none':'';if(!c.hidden)visibles++;grid.append(c);}
 const resultado=$('resultado-catalogo');if(resultado)resultado.textContent=listo?visibles+' producto'+(visibles===1?'':'s'):'';
 let vacio=$('categoria-vacia');if(listo&&visibles===0){if(!vacio){vacio=nodo('p','categoria-vacia','No encontramos productos. Prueba otro filtro o categoría.');vacio.id='categoria-vacia';grid.append(vacio);}}else vacio?.remove();
}
function filtrarCategoria(categoria){
 categoriaActual=Object.hasOwn(nombresCategorias,categoria)?categoria:'todos';
 restablecerFiltros();
 const seccion=$('novedades');
 if(!seccion)return;
 // La hoja de estilos oculta el catálogo hasta seleccionar una colección.
 seccion.style.display='block';
 aplicarFiltroCategoria();
 cerrarMenuCategorias();
 seccion.scrollIntoView({behavior:'smooth',block:'start'});
}
function cerrarMenuCategorias(){
 const menu=document.querySelector('.menu-hamburguesa');
 menu?.classList.remove('is-open');
 $('menu-categorias-btn')?.setAttribute('aria-expanded','false');
}
function iniciarMenuCategorias(){
 const menu=document.querySelector('.menu-hamburguesa'),btn=$('menu-categorias-btn');
 btn?.addEventListener('click',()=>{const abierto=menu.classList.toggle('is-open');btn.setAttribute('aria-expanded',String(abierto));});
 document.addEventListener('click',e=>{
  const enlace=e.target.closest('[data-filtro-categoria]');
  if(enlace){e.preventDefault();filtrarCategoria(enlace.dataset.filtroCategoria);return;}
  if(menu&&!menu.contains(e.target))cerrarMenuCategorias();
 });
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&menu?.classList.contains('is-open')){cerrarMenuCategorias();btn?.focus();}});
}
function crearTarjetaProducto(p){
 const card=nodo('div','producto-card');card.dataset.categoria=p.categoria;card.dataset.id=p.id;
  const foto=nodo('div','producto-img');const fotoBtn=nodo('button','foto-producto-btn');fotoBtn.type='button';fotoBtn.setAttribute('aria-label','Ver '+p.nombre);fotoBtn.append(crearImagen(p));fotoBtn.onclick=()=>abrirDetalle(p.id);foto.append(fotoBtn);
  if(Number(p.stock)===0||p.etiqueta)foto.append(nodo('span','tag',Number(p.stock)===0?'Agotado':p.etiqueta));
  const fav=nodo('button','btn-favorito');fav.type='button';fav.dataset.id=p.id;actualizarFavorito(fav,p.id);fav.onclick=()=>alternarFavorito(p.id);foto.append(fav);
  const info=nodo('div','producto-info');info.append(nodo('p','producto-categoria',nombresCategorias[p.categoria]||p.categoria),nodo('h4',null,p.nombre),crearPrecio(p));
  const stock=nodo('p','stock '+(Number(p.stock)<=1?'stock-alerta':''),Number(p.stock)===0?'Agotado':Number(p.stock)===1?'¡Última unidad!':'Disponibles: '+p.stock+' u.');info.append(stock);
  const btn=nodo('button','btn-add-cart',Number(p.stock)===0?'Agotado':'Añadir al carrito');btn.disabled=Number(p.stock)===0;btn.type='button';btn.onclick=()=>agregarAlCarrito(p.id);const detalle=nodo('button','btn-detalle','Ver detalles');detalle.type='button';detalle.onclick=()=>abrirDetalle(p.id);info.append(btn,detalle);card.append(foto,info);
 return card;
}
function seleccionarDestacados(productos){
 return productos.filter(p=>p.oferta_activa===true&&Number(p.stock)>0&&Number(p.precio_descuento)>0&&Number(p.precio_descuento)<Number(p.precio)).sort((a,b)=>porcentajeOferta(b)-porcentajeOferta(a)).slice(0,4);
}
function mostrarDestacados(){
 const grid=$('ofertas-grid');if(!grid)return;
 grid.replaceChildren();const ofertas=seleccionarDestacados(catalogo);
 for(const p of ofertas)grid.append(crearTarjetaProducto(p));
 if(!ofertas.length){const aviso=nodo('p','categoria-vacia','Por el momento no hay ofertas disponibles. Explora nuestras colecciones.');grid.append(aviso);}
}
function mostrarCatalogo(){
 const grid=$('contenedor-productos');grid.replaceChildren();
 for(const p of catalogo)grid.append(crearTarjetaProducto(p));
 aplicarFiltroCategoria();mostrarDestacados();
}
let categoriasFirma='',productosFirma='',secuenciaConsulta=0,ultimaAplicada=0;
const categoriasEspeciales=new Set(['todos','ofertas','favoritos']);
function actualizarCategorias(categorias,productos){
 const validas=categorias.filter(c=>c&&/^[a-z][a-z0-9_-]*$/.test(c.id)&&typeof c.nombre==='string'&&!categoriasEspeciales.has(c.id));
 const ids=new Set(validas.map(c=>c.id));
 for(const k of Object.keys(nombresCategorias))if(!categoriasEspeciales.has(k)&&!ids.has(k))delete nombresCategorias[k];
 const menu=$('menu-categorias-lista'),grid=document.querySelector('.categorias-grid');
 const links=new Map([...menu.querySelectorAll('[data-filtro-categoria]')].map(el=>[el.dataset.filtroCategoria,el]));
 const cards=new Map([...grid.querySelectorAll('[data-filtro-categoria]')].map(el=>[el.dataset.filtroCategoria,el]));
 for(const [id,el] of links)if(!categoriasEspeciales.has(id)&&!ids.has(id))el.remove();
 for(const [id,el] of cards)if(!ids.has(id))el.remove();
 for(const c of validas){
  nombresCategorias[c.id]=c.nombre;
  let link=links.get(c.id);if(!link){link=nodo('a');link.href='#novedades';link.dataset.filtroCategoria=c.id;}
  if(link.textContent!==c.nombre)link.textContent=c.nombre;
  menu.append(link);
  let card=cards.get(c.id);
  if(!card){card=nodo('a','categoria-card cat-dinamica');card.href='#novedades';card.dataset.filtroCategoria=c.id;const h=nodo('h3');const flecha=nodo('span',null,'›');flecha.setAttribute('aria-hidden','true');h.append(document.createTextNode(c.nombre+' '),flecha);card.append(h);}
  const h=card.querySelector('h3');if(h){const texto=[...h.childNodes].find(n=>n.nodeType===3&&n.textContent.trim());if(texto&&texto.textContent.trim()!==c.nombre)texto.textContent=c.nombre+' ';}
  if(card.classList.contains('cat-dinamica')){const p=productos.find(x=>x.categoria===c.id);card.style.backgroundImage=p?'url('+JSON.stringify(imagenSegura(p.imagen))+')':'none';}
  grid.append(card);
 }
 if(!Object.hasOwn(nombresCategorias,categoriaActual))categoriaActual='todos';
}
async function obtenerCatalogo(){
 const secuencia=++secuenciaConsulta,control=new AbortController(),timeout=setTimeout(()=>control.abort(),12000);
 try{
  const [productos,categorias]=await Promise.all([
   apiSupabase('/rest/v1/productos?select=id,nombre,categoria,imagen,etiqueta,descripcion,precio,precio_descuento,oferta_activa,stock&activo=eq.true&order=orden.asc,nombre.asc',{signal:control.signal}),
   apiSupabase('/rest/v1/categorias?select=id,nombre,orden&order=orden.asc,id.asc',{signal:control.signal})
  ]);
  if(!Array.isArray(productos)||!Array.isArray(categorias))throw new Error('Catálogo inválido');
  return {productos,categorias,secuencia};
 }finally{clearTimeout(timeout);}
}
function aplicarCatalogo(data){
 if(data.secuencia&&data.secuencia<ultimaAplicada)return false;
 if(data.secuencia)ultimaAplicada=data.secuencia;
 const nuevaFirma=JSON.stringify(data.productos),nuevaCategorias=JSON.stringify(data.categorias);
 const productoCambio=!listo||productosFirma!==nuevaFirma,catCambio=!listo||categoriasFirma!==nuevaCategorias;
 const detalle=$('detalle-producto'),detalleId=detalle?.open?detalle.dataset.productoId:null;
 const detallePrevio=detalleId?catalogo.find(p=>p.id===detalleId):null;
 catalogo=data.productos;listo=true;productosFirma=nuevaFirma;categoriasFirma=nuevaCategorias;
 if(catCambio||productoCambio)actualizarCategorias(data.categorias,catalogo);
 if(productoCambio||catCambio){
  mostrarCatalogo();
  if(detalleId){const p=catalogo.find(x=>x.id===detalleId);if(!p){detalle.close();avisarActualizacion('Este producto ya no está disponible.');}else if(catCambio||JSON.stringify(p)!==JSON.stringify(detallePrevio))abrirDetalle(detalleId);}
 }else reintentarFotos();
 let cambio=false;
 carrito=carrito.flatMap(item=>{const p=catalogo.find(x=>x.id===item.id||x.nombre===item.nombre);if(!p||p.stock<1){cambio=true;return [];}const cantidad=Math.min(item.cantidad,p.stock);if(Number(item.precio)!==precioVenta(p)||cantidad!==item.cantidad)cambio=true;return [{id:p.id,nombre:p.nombre,imagen:p.imagen,precio:precioVenta(p),cantidad}];});
 if(productoCambio||catCambio||cambio)guardar();
 return cambio;
}
async function cargarCatalogo(){return aplicarCatalogo(await obtenerCatalogo());}
function agregarAlCarrito(id){if(!listo||enviando)return;const p=catalogo.find(x=>x.id===id);if(!p)return;let item=carrito.find(x=>x.id===id);if((item?.cantidad||0)>=p.stock){alert('No hay más unidades disponibles.');return;}if(item)item.cantidad++;else carrito.push({id:p.id,nombre:p.nombre,precio:precioVenta(p),imagen:p.imagen,cantidad:1});guardar();mostrarModal('modal-carrito',true);}
function cambiarCantidad(id,delta){if(enviando)return;const item=carrito.find(x=>x.id===id),p=catalogo.find(x=>x.id===id);if(!item||!p)return;const n=item.cantidad+delta;if(n<=0){eliminarDelCarrito(id);return;}if(n>p.stock){alert('No hay más unidades disponibles.');return;}item.cantidad=n;guardar();}
function eliminarDelCarrito(id){if(enviando)return;carrito=carrito.filter(x=>x.id!==id);guardar();}
function actualizarCarritoUI(){
 const cont=$('items-carrito');if(!cont)return;cont.replaceChildren();const badge=document.querySelector('.badge');if(badge)badge.textContent=carrito.reduce((s,x)=>s+x.cantidad,0);
 if(!carrito.length)cont.append(nodo('p','carrito-vacio','Tu carrito está vacío.'));
 for(const item of carrito){const el=nodo('div','item-carrito');const img=nodo('img');img.src=imagenSegura(item.imagen);img.decoding='async';img.alt=item.nombre;const d=nodo('div','item-detalles');d.append(nodo('h5',null,item.nombre),nodo('p',null,money(item.precio)+' x '+item.cantidad),nodo('strong',null,'Subtotal: '+money(item.precio*item.cantidad)));const qty=nodo('div','control-cantidad');const menos=nodo('button',null,'−'),mas=nodo('button',null,'+');menos.type=mas.type='button';menos.setAttribute('aria-label','Reducir cantidad de '+item.nombre);mas.setAttribute('aria-label','Aumentar cantidad de '+item.nombre);menos.onclick=()=>cambiarCantidad(item.id,-1);mas.onclick=()=>cambiarCantidad(item.id,1);mas.disabled=!catalogo.some(p=>p.id===item.id&&p.stock>item.cantidad);qty.append(menos,nodo('span',null,item.cantidad),mas);d.append(qty);const b=nodo('button','btn-eliminar','Eliminar');b.type='button';b.addEventListener('click',()=>eliminarDelCarrito(item.id));el.append(img,d,b);cont.append(el);}
 if($('total-carrito'))$('total-carrito').textContent=money(carrito.reduce((s,x)=>s+x.precio*x.cantidad,0));
 const ahorro=carrito.reduce((s,x)=>{const p=catalogo.find(p=>p.id===x.id);return s+(p?Math.max(0,Number(p.precio)-x.precio)*x.cantidad:0);},0);if($('ahorro-carrito')){$('ahorro-carrito').hidden=ahorro<=0;$('ahorro-carrito').textContent='Ahorras '+money(ahorro);}
}
async function enviarPedidoWhatsApp(metodoForzado=null){
 if(MODO_VISTA_PREVIA){alert('Vista previa: no se registrarán pedidos ni se enviarán mensajes.');return;}
 if(enviando)return;if(!listo||!carrito.length){alert('El catálogo o carrito no está disponible.');return;}const form=$('form-checkout');if(!form.reportValidity())return;
 enviando=true;const botones=[...form.querySelectorAll('button')];botones.forEach(b=>b.disabled=true);
 try{
  const cambio=await cargarCatalogo();if(cambio||!carrito.length){mostrarModal('modal-checkout',false);mostrarModal('modal-carrito',true);alert('Los precios o existencias cambiaron. Revisa tu carrito.');return;}
  const metodo=metodoForzado||document.querySelector('input[name="pago"]:checked')?.value||'Yape/Plin';
  const id=crypto.randomUUID();const items=carrito.map(({id,cantidad,precio})=>({id,cantidad,precio}));
  await apiSupabase('/rest/v1/pedidos',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({id,items,metodo})});
  let mensaje='*NUEVO PEDIDO - LUXEPOINT USA*\nReferencia: '+id+'\nEstado: pendiente de confirmación\n\n';
  for(const [label,campo] of [['Nombre','nombre'],['DNI/CE','dni'],['Teléfono','telefono'],['Correo','correo'],['Dirección','direccion'],['Distrito','distrito'],['Referencia','referencia']])mensaje+=label+': '+($('cliente-'+campo)?.value.trim()||'-')+'\n';
  mensaje+='\nMétodo: '+metodo+'\n\n';for(const x of carrito)mensaje+=x.nombre+' x'+x.cantidad+' - '+money(x.precio*x.cantidad)+'\n';
  mensaje+='\n*TOTAL: '+money(carrito.reduce((s,x)=>s+x.precio*x.cantidad,0))+'*\nPor favor confirma disponibilidad y pago.';if(metodo==='Tarjeta')mensaje+='\nSolicito el enlace de Mercado Pago.';
  carrito=[];guardar();mostrarModal('modal-checkout',false);location.assign('https://wa.me/'+NUMERO_WHATSAPP+'?text='+encodeURIComponent(mensaje));
 }catch(error){alert('No se pudo confirmar el registro del pedido: '+error.message+'; si se interrumpió la conexión, consulta por WhatsApp antes de repetir.');}finally{enviando=false;botones.forEach(b=>b.disabled=false);}
}
function pagarConMercadoPago(){return enviarPedidoWhatsApp('Tarjeta');}
document.addEventListener('DOMContentLoaded',()=>{
 const firmaInicial=firmaPagina(document);
 if(MODO_VISTA_PREVIA){const aviso=nodo('p',null,'VISTA DE PRUEBAS · Catálogo real, pedidos deshabilitados');aviso.style.cssText='background:#f7e4aa;color:#352a17;text-align:center;padding:10px;font-size:13px;font-weight:700';aviso.setAttribute('role','status');document.body.prepend(aviso);const pago=$('btn-ir-checkout');if(pago){pago.textContent='Modo prueba · Sin pedidos reales';pago.disabled=true;}}
 iniciarMenuCategorias();iniciarHerramientas();$('abrir-buscador')?.addEventListener('click',()=>{filtrarCategoria('todos');$('buscar-catalogo')?.focus({preventScroll:true});});actualizarCarritoUI();cargarCatalogo().then(cambio=>{if(cambio)avisarActualizacion('Revisamos precios y disponibilidad de tu carrito.');if(!restaurarVistaActualizada(firmaInicial)){const id=new URLSearchParams(location.search).get('producto');if(id&&catalogo.some(p=>p.id===id)){filtrarCategoria('todos');abrirDetalle(id);}}}).catch(error=>{listo=false;const el=$('estado-catalogo');if(el)el.textContent='No se pudo cargar el catálogo. Reintentaremos automáticamente.';const ofertas=$('ofertas-grid');if(ofertas)ofertas.replaceChildren(nodo('p','categoria-vacia','No se pudieron cargar las promociones. Reintentaremos automáticamente.'));console.error(error);}).finally(()=>iniciarActualizaciones(firmaInicial));
 $('cart-btn')?.addEventListener('click',e=>{e.preventDefault();mostrarModal('modal-carrito',true);});
 $('cerrar-carrito')?.addEventListener('click',()=>mostrarModal('modal-carrito',false));$('cerrar-checkout')?.addEventListener('click',()=>mostrarModal('modal-checkout',false));
 $('btn-ir-checkout')?.addEventListener('click',()=>{if(!listo||!carrito.length){alert('Tu carrito no está disponible o está vacío.');return;}mostrarModal('modal-carrito',false);mostrarModal('modal-checkout',true);});
 $('form-checkout')?.addEventListener('submit',e=>{e.preventDefault();enviarPedidoWhatsApp();});
 window.addEventListener('click',e=>{if(e.target===$('modal-carrito'))mostrarModal('modal-carrito',false);if(e.target===$('modal-checkout'))mostrarModal('modal-checkout',false);});
});
