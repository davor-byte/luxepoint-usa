'use strict';
(()=>{
 const live=location.origin==='https://luxepoint-usa.pages.dev';
 const $=id=>document.getElementById(id);
 const params=new URLSearchParams(location.hash.slice(1));
 let access=params.get('access_token');
 const type=params.get('type');
 const error=params.has('error')||params.has('error_code')||new URLSearchParams(location.search).has('error');
 // Los enlaces de autenticación no se conservan en el historial ni se guardan en almacenamiento local.
 if(location.hash||location.search)history.replaceState(null,'',location.pathname);
 params.delete('access_token');params.delete('refresh_token');
 const status=t=>$('estado').textContent=t;
 const send=$('solicitar'),set=$('establecer');let busy=false;
 const generic='Si el correo corresponde a una cuenta, recibirás un enlace para establecer tu contraseña. Revisa también el correo no deseado.';
 async function req(path,method='GET',body,token=null){
  const response=await fetch(SUPABASE_URL+path,{method,cache:'no-store',referrerPolicy:'no-referrer',headers:{apikey:SUPABASE_KEY,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});
  if(!response.ok)throw new Error('No se pudo completar la solicitud.');
  return response.json();
 }
 function showSend(message){access=null;set.hidden=true;send.hidden=false;status(message);}
 async function run(){
  if(!live){access=null;status('La activación real solo está disponible en la dirección oficial de LuxePoint.');return;}
  if(!access||!['invite','recovery'].includes(type)||error){showSend(error?'El enlace no es válido o ha caducado. Solicita uno nuevo.':'Introduce tu correo para recibir un enlace seguro.');return;}
  try{
   const user=await req('/auth/v1/user','GET',null,access);
   if(!user?.id||!user.email)throw Error('Cuenta no válida.');
   const admin=await req('/rest/v1/administradores?select=user_id&user_id=eq.'+encodeURIComponent(user.id),'GET',null,access);
   if(!Array.isArray(admin)||!admin.some(a=>a.user_id===user.id))throw Error('Sin acceso al panel.');
   $('cuenta').textContent='Cuenta: '+user.email;
   $('nombre').value=String(user.user_metadata?.display_name||user.user_metadata?.name||'').slice(0,80);
   $('titulo').textContent='Establece tu contraseña';
   $('descripcion').textContent='Elige una contraseña nueva de al menos 12 caracteres. No la compartas con otras personas.';
   send.hidden=true;set.hidden=false;status('Enlace verificado. Puedes guardar tu contraseña.');
  }catch{showSend('El enlace no es válido o esta cuenta no tiene autorización. Solicita uno nuevo o contacta al administrador.');}
 }
 send.addEventListener('submit',async e=>{
  e.preventDefault();if(!live||busy)return;busy=true;const btn=send.querySelector('button');btn.disabled=true;
  try{await req('/auth/v1/recover?redirect_to='+encodeURIComponent(location.origin+'/activar.html'),'POST',{email:$('correo').value.trim()});}catch{/* Misma respuesta para no revelar si una cuenta existe. */}
  send.reset();status(generic);btn.disabled=false;busy=false;
 });
 set.addEventListener('submit',async e=>{
  e.preventDefault();if(!live||busy||!access)return;
  const pwd=$('clave').value;if(pwd.length<12||pwd!==$('confirmar').value){status('Las contraseñas deben coincidir y tener al menos 12 caracteres.');return;}
  busy=true;const btn=set.querySelector('button');btn.disabled=true;
  try{
   const name=$('nombre').value.trim();
   await req('/auth/v1/user','PUT',{password:pwd,...(name?{data:{display_name:name}}:{})},access);
   access=null;set.reset();set.hidden=true;send.hidden=true;$('titulo').textContent='Contraseña guardada';$('descripcion').textContent='Ya puedes ingresar al panel con tu correo y tu nueva contraseña.';status('Acceso activado correctamente.');
  }catch{set.reset();showSend('No se pudo guardar la contraseña. Solicita otro enlace e inténtalo de nuevo.');}
  finally{busy=false;btn.disabled=false;}
 });
 run();
})();