// LuxePoint 2.1. Las señales Realtime invalidan el catálogo; REST sigue siendo la fuente de verdad.
const INTERVALO_CATALOGO=30000, INTERVALO_VERSION=30000;
const CLAVE_VISTA='luxepoint_vista_actualizacion_v21';
let avisoTimer=null, tareaActualizacion=null;
function avisarActualizacion(texto){
 const aviso=$('aviso-actualizacion');if(!aviso)return;
 clearTimeout(avisoTimer);aviso.textContent=texto;aviso.hidden=false;
 avisoTimer=setTimeout(()=>{aviso.hidden=true;},8000);
}
function hashVersion(contenido){
 let h=2166136261;for(let i=0;i<contenido.length;i++){h^=contenido.charCodeAt(i);h=Math.imul(h,16777619);}
 return (h>>>0).toString(16).padStart(8,'0');
}
function firmaPagina(doc){
 // Comparar exclusivamente recursos y versión estáticos, no el DOM vivo del navegador.
 const version=doc.querySelector('meta[name="luxepoint-version"]')?.getAttribute('content')||'';
 const recursos=[...doc.querySelectorAll('link[rel="stylesheet"][href],script[src]')].map(n=>n.getAttribute('src')||n.getAttribute('href')).filter(s=>s&&!/^(?:[a-z]+:|\/\/)/i.test(s));
 return hashVersion(JSON.stringify([version,recursos]));
}
function huellaPublicada(doc){
 // Las dos huellas de contenido se obtienen de HTML del servidor, nunca de la página renderizada.
 const raiz=doc.documentElement.cloneNode(true);
 raiz.querySelectorAll('script[data-cf-beacon],script[src*="static.cloudflareinsights.com"]').forEach(n=>n.remove());
 return hashVersion(raiz.outerHTML);
}
function leerVistaPendiente(){try{return JSON.parse(sessionStorage.getItem(CLAVE_VISTA)||'null');}catch{return null;}}
function restaurarVistaActualizada(firma){
 const saved=leerVistaPendiente();if(!saved||saved.firma!==firma||new URL(location.href).searchParams.get('_lpv')!==saved.destino)return false;
 try{sessionStorage.removeItem(CLAVE_VISTA);}catch{}
 try{const u=new URL(location.href);u.searchParams.delete('_lpv');history.replaceState(null,'',u.href);}catch{}
 categoriaActual=Object.hasOwn(nombresCategorias,saved.categoria)?saved.categoria:'todos';
 const sec=$('novedades');if(saved.abierto&&sec)sec.style.display='block';
 for(const [id,key] of [['buscar-catalogo','consulta'],['max-precio','max'],['orden-catalogo','orden']])if($(id)&&typeof saved[key]==='string')$(id).value=saved[key];
 if($('solo-stock'))$('solo-stock').checked=!!saved.stock;
 aplicarFiltroCategoria();requestAnimationFrame(()=>window.scrollTo(0,Number(saved.scroll)||0));return true;
}
function guardarVistaActualizada(version){
 const sec=$('novedades');
 const payload={destino:version.clave,firma:version.firma,fecha:Date.now(),categoria:categoriaActual,abierto:!!sec&&getComputedStyle(sec).display!=='none',consulta:$('buscar-catalogo')?.value||'',max:$('max-precio')?.value||'',orden:$('orden-catalogo')?.value||'original',stock:!!$('solo-stock')?.checked,scroll:window.scrollY};
 try{sessionStorage.setItem(CLAVE_VISTA,JSON.stringify(payload));return true;}catch{return false;}
}
function checkoutOcupado(){return enviando||!!$('modal-checkout')?.classList.contains('active');}
function navegacionOcupada(){
 const foco=document.activeElement;
 return checkoutOcupado()||!!$('modal-carrito')?.classList.contains('active')||!!$('detalle-producto')?.open||!!document.querySelector('.menu-hamburguesa.is-open')||!!foco?.matches('input,textarea,select,[contenteditable="true"]');
}
function iniciarActualizaciones(firmaInicial){
 if(tareaActualizacion)return;
 let refrescando=false,pendiente=false,debounce=null,verificando=false,versionPendiente=null,huellaInicialRemota=null,recargando=false,cliente=null,canal=null;
 const ejecutarRecarga=()=>{
  if(!versionPendiente||recargando||document.hidden||navegacionOcupada()||refrescando)return false;
  const intento=leerVistaPendiente();
  // Evita bucles si la caché del servidor todavía entrega el HTML anterior.
  if(intento?.destino===versionPendiente.clave&&Date.now()-intento.fecha<90000)return false;
  if(!guardarVistaActualizada(versionPendiente)){avisarActualizacion('Hay una nueva versión disponible. Actualiza cuando te convenga.');return false;}
  recargando=true;const u=new URL(location.href);u.searchParams.set('_lpv',versionPendiente.clave);location.replace(u.href);return true;
 };
 async function refrescar(){
  if(document.hidden||checkoutOcupado()||refrescando){pendiente=true;return;}
  refrescando=true;pendiente=false;
  try{
   const data=await obtenerCatalogo();
   // No tocar el carrito mientras el usuario está rellenando o enviando un pedido.
   if(checkoutOcupado()||document.hidden){pendiente=true;return;}
   const primera=!listo,cambio=aplicarCatalogo(data);
   if(primera&&!restaurarVistaActualizada(firmaInicial)){const id=new URLSearchParams(location.search).get('producto');if(id&&catalogo.some(p=>p.id===id)){filtrarCategoria('todos');abrirDetalle(id);}}
   if(cambio)avisarActualizacion('Actualizamos tu carrito por cambios de precio o disponibilidad. Revisa el total.');
  }catch(error){
   if(!listo){const aviso=$('estado-catalogo');if(aviso)aviso.textContent='Sin conexión al catálogo. Reintentaremos automáticamente.';}
   console.warn('No se pudo sincronizar el catálogo; se conserva la última versión.',error?.message);
  }finally{
   refrescando=false;
   if(pendiente&&!document.hidden&&!checkoutOcupado())programar();
   ejecutarRecarga();
  }
 }
 function programar(){
  pendiente=true;clearTimeout(debounce);
  if(!document.hidden&&!checkoutOcupado()&&!refrescando)debounce=setTimeout(refrescar,350);
 }
 async function comprobarVersion(){
  if(document.hidden||verificando||recargando)return;
  verificando=true;
  const control=new AbortController(),timeout=setTimeout(()=>control.abort(),12000);
  try{
   const url=new URL('index.html',location.href);url.searchParams.set('_lpcheck',String(Date.now()));
   const res=await fetch(url.href,{cache:'no-store',signal:control.signal});
   if(!res.ok)return;
   const doc=new DOMParser().parseFromString(await res.text(),'text/html');
   if(!doc.querySelector('meta[name="luxepoint-version"]')||!doc.querySelector('#contenedor-productos'))return;
   const firma=firmaPagina(doc),huella=huellaPublicada(doc);
   if(huellaInicialRemota===null)huellaInicialRemota=huella;
   versionPendiente=firma!==firmaInicial||huella!==huellaInicialRemota?{firma,clave:huella}:null;
   ejecutarRecarga();
  }catch(error){/* El catálogo sigue funcionando aunque falle la comprobación de versión. */}
  finally{clearTimeout(timeout);verificando=false;}
 }
 function conectarRealtime(){
  try{
   if(!window.supabase?.createClient)return;
   cliente=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
   canal=cliente.channel('luxepoint-catalogo-publico')
    .on('postgres_changes',{event:'*',schema:'public',table:'productos'},programar)
    .on('postgres_changes',{event:'*',schema:'public',table:'categorias'},programar)
    .subscribe(estado=>{if(estado==='SUBSCRIBED'){console.info('LuxePoint: catálogo Realtime conectado');programar();}else if(estado==='CHANNEL_ERROR'||estado==='TIMED_OUT'||estado==='CLOSED'){console.info('LuxePoint: sincronización periódica disponible');}});
  }catch(error){console.warn('LuxePoint: Realtime no disponible; sigue activa la sincronización periódica.');}
 }
 tareaActualizacion={programar,comprobarVersion};
 // El SDK se carga de forma asíncrona: su ausencia nunca bloquea la tienda ni el respaldo REST.
 if(window.supabase?.createClient)conectarRealtime();
 else{const sdk=document.createElement('script');sdk.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0';sdk.async=true;sdk.crossOrigin='anonymous';sdk.addEventListener('load',conectarRealtime,{once:true});sdk.addEventListener('error',()=>console.info('LuxePoint: sincronización periódica disponible'),{once:true});document.head.append(sdk);}
 setInterval(programar,INTERVALO_CATALOGO);
 setInterval(comprobarVersion,INTERVALO_VERSION);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){programar();comprobarVersion();}});
 window.addEventListener('online',()=>{programar();comprobarVersion();});
 window.addEventListener('focus',()=>{programar();comprobarVersion();});
 document.addEventListener('luxepoint:modalcerrado',()=>{if(pendiente)programar();setTimeout(ejecutarRecarga,400);});
 document.addEventListener('focusout',()=>{if(versionPendiente)setTimeout(ejecutarRecarga,400);});
 document.addEventListener('click',()=>{if(versionPendiente)setTimeout(ejecutarRecarga,400);});
 // Recupera errores de la primera carga y detecta si el HTML cambió mientras se abría la pestaña.
 programar();comprobarVersion();
}
