
const NUMERO_WHATSAPP='51978398707';
const $=id=>document.getElementById(id);
const money=n=>'S/. '+Number(n).toFixed(2);
let carrito=[];
try{const saved=JSON.parse(localStorage.getItem('luxepoint_carrito'));if(Array.isArray(saved))carrito=saved.filter(x=>x&&Number.isInteger(x.cantidad)&&x.cantidad>0);}catch{}
let catalogo=[], listo=false, categoriaActual='todos', enviando=false;
function nodo(tag,clase,text){const e=document.createElement(tag);if(clase)e.className=clase;if(text!=null)e.textContent=text;return e;}
function precioVenta(p){return Number(p.oferta_activa?p.precio_descuento:p.precio);}
function guardar(){try{localStorage.setItem('luxepoint_carrito',JSON.stringify(carrito));}catch{} actualizarCarritoUI();}
function mostrarModal(id,activo){$(id)?.classList.toggle('active',activo);}
const nombresCategorias={todos:'Catálogo Luxepoint',carteras:'Carteras',perfumes:'Perfumes Hombre',perfumes_mujer:'Perfumes Mujer',relojes:'Relojes',termos:'Termos',zapatillas:'Zapatillas'};
function aplicarFiltroCategoria(){
 const seccion=$('novedades');
 if(!seccion)return;
 const titulo=seccion.querySelector('.section-title');if(titulo)titulo.textContent=nombresCategorias[categoriaActual]||nombresCategorias.todos;
 let visibles=0;
 document.querySelectorAll('.producto-card').forEach(c=>{c.hidden=categoriaActual!=='todos'&&c.dataset.categoria!==categoriaActual;c.style.display=c.hidden?'none':'';if(!c.hidden)visibles++;});
 const grid=$('contenedor-productos');if(!grid)return;
 let vacio=$('categoria-vacia');
 if(listo&&visibles===0){if(!vacio){vacio=nodo('p','categoria-vacia','No hay productos en esta categoría.');vacio.id='categoria-vacia';grid.append(vacio);}}
 else vacio?.remove();
}
function filtrarCategoria(categoria){
 categoriaActual=Object.hasOwn(nombresCategorias,categoria)?categoria:'todos';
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
function mostrarCatalogo(){
 const grid=$('contenedor-productos');grid.replaceChildren();
 for(const p of catalogo){
  const card=nodo('div','producto-card');card.dataset.categoria=p.categoria;
  const foto=nodo('div','producto-img');const img=nodo('img');img.src=imagenSegura(p.imagen);img.alt=p.nombre;img.loading='lazy';img.onerror=()=>{img.onerror=null;img.src='img/luxepoint.png';};foto.append(img);
  if(p.stock===0||p.etiqueta)foto.append(nodo('span','tag',p.stock===0?'Agotado':p.etiqueta));
  const info=nodo('div','producto-info');info.append(nodo('h4',null,p.nombre));
  const precio=nodo('p','precio');if(p.oferta_activa){precio.append(nodo('del','precio-original',money(p.precio)),nodo('span','precio-oferta',money(precioVenta(p))));const pct=Math.floor(100*(Number(p.precio)-precioVenta(p))/Number(p.precio)+1e-9);if(pct>0)precio.append(nodo('span','etiqueta-oferta','-'+pct+'%'));}else precio.textContent=money(p.precio);
  info.append(precio);if(p.descripcion)info.append(nodo('p','descripcion',p.descripcion));info.append(nodo('p','stock','Disponibles: '+p.stock+' u.'));
  const btn=nodo('button','btn-add-cart',p.stock===0?'Agotado':'Añadir al carrito');btn.disabled=p.stock===0;btn.addEventListener('click',()=>agregarAlCarrito(p.id));info.append(btn);card.append(foto,info);grid.append(card);
  card.hidden=categoriaActual!=='todos'&&p.categoria!==categoriaActual;card.style.display=card.hidden?'none':'';
 }
 aplicarFiltroCategoria();
}
async function cargarCatalogo(){
 const data=await apiSupabase('/rest/v1/productos?select=id,nombre,categoria,imagen,etiqueta,descripcion,precio,precio_descuento,oferta_activa,stock&activo=eq.true&order=orden.asc,nombre.asc');
 if(!Array.isArray(data))throw new Error('Catálogo inválido');
 catalogo=data;listo=true;mostrarCatalogo();
 let cambio=false;
 carrito=carrito.flatMap(item=>{const p=catalogo.find(x=>x.id===item.id||x.nombre===item.nombre);if(!p||p.stock<1){cambio=true;return [];}const cantidad=Math.min(item.cantidad,p.stock);if(Number(item.precio)!==precioVenta(p)||cantidad!==item.cantidad)cambio=true;return [{id:p.id,nombre:p.nombre,imagen:p.imagen,precio:precioVenta(p),cantidad}];});
 guardar();return cambio;
}
function agregarAlCarrito(id){if(!listo)return;const p=catalogo.find(x=>x.id===id);if(!p)return;let item=carrito.find(x=>x.id===id);if((item?.cantidad||0)>=p.stock){alert('No hay más unidades disponibles.');return;}if(item)item.cantidad++;else carrito.push({id:p.id,nombre:p.nombre,precio:precioVenta(p),imagen:p.imagen,cantidad:1});guardar();mostrarModal('modal-carrito',true);}
function eliminarDelCarrito(id){carrito=carrito.filter(x=>x.id!==id);guardar();}
function actualizarCarritoUI(){
 const cont=$('items-carrito');if(!cont)return;cont.replaceChildren();const badge=document.querySelector('.badge');if(badge)badge.textContent=carrito.reduce((s,x)=>s+x.cantidad,0);
 if(!carrito.length)cont.append(nodo('p','carrito-vacio','Tu carrito está vacío.'));
 for(const item of carrito){const el=nodo('div','item-carrito');const img=nodo('img');img.src=imagenSegura(item.imagen);img.alt=item.nombre;const d=nodo('div','item-detalles');d.append(nodo('h5',null,item.nombre),nodo('p',null,money(item.precio)+' x '+item.cantidad),nodo('strong',null,'Subtotal: '+money(item.precio*item.cantidad)));const b=nodo('button','btn-eliminar','Eliminar');b.type='button';b.addEventListener('click',()=>eliminarDelCarrito(item.id));el.append(img,d,b);cont.append(el);}
 if($('total-carrito'))$('total-carrito').textContent=money(carrito.reduce((s,x)=>s+x.precio*x.cantidad,0));
}
async function enviarPedidoWhatsApp(metodoForzado=null){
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
 iniciarMenuCategorias();actualizarCarritoUI();cargarCatalogo().catch(error=>{listo=false;const el=$('estado-catalogo');if(el)el.textContent='No se pudo cargar el catálogo. Actualiza la página para reintentar.';console.error(error);});
 $('cart-btn')?.addEventListener('click',e=>{e.preventDefault();mostrarModal('modal-carrito',true);});
 $('cerrar-carrito')?.addEventListener('click',()=>mostrarModal('modal-carrito',false));$('cerrar-checkout')?.addEventListener('click',()=>mostrarModal('modal-checkout',false));
 $('btn-ir-checkout')?.addEventListener('click',()=>{if(!listo||!carrito.length){alert('Tu carrito no está disponible o está vacío.');return;}mostrarModal('modal-carrito',false);mostrarModal('modal-checkout',true);});
 $('form-checkout')?.addEventListener('submit',e=>{e.preventDefault();enviarPedidoWhatsApp();});
 window.addEventListener('click',e=>{if(e.target===$('modal-carrito'))mostrarModal('modal-carrito',false);if(e.target===$('modal-checkout'))mostrarModal('modal-checkout',false);});
});

// AVISO TEMPORIZADO DE SORTEO (50 SEGUNDOS)
// ==========================================

let tiempoRestanteSorteo = 50;
let intervaloSorteo = null;

function iniciarSorteoAviso() {
    const modal = document.getElementById('modal-sorteo');
    const timerElem = document.getElementById('timer-sorteo');
    const progressFill = document.getElementById('progress-fill');
    const btnCerrar = document.getElementById('btn-cerrar-sorteo');

    if (!modal) return;

    // Mostrar el modal tras 1.5 segundos de cargar la página
    setTimeout(() => {
        modal.classList.add('active');

        intervaloSorteo = setInterval(() => {
            tiempoRestanteSorteo--;
            if (timerElem) timerElem.innerText = tiempoRestanteSorteo;

            // Actualizar la barra de progreso proporcionalmente
            if (progressFill) {
                const porcentaje = (tiempoRestanteSorteo / 50) * 100;
                progressFill.style.width = `${porcentaje}%`;
            }

            if (tiempoRestanteSorteo <= 0) {
                cerrarSorteoModal();
            }
        }, 1000);
    }, 1500);

    if (btnCerrar) {
        btnCerrar.addEventListener('click', cerrarSorteoModal);
    }
}

function cerrarSorteoModal() {
    const modal = document.getElementById('modal-sorteo');
    if (modal) modal.classList.remove('active');
    if (intervaloSorteo) clearInterval(intervaloSorteo);
}

// Ejecutar el temporizador cuando se carga la página
document.addEventListener('DOMContentLoaded', () => {
    iniciarSorteoAviso();
});
