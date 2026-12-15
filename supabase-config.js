// Public API key: RLS en PostgreSQL protege las escrituras.
const SUPABASE_URL = 'https://pevtpwlltsfbrsnirphf.supabase.co';
const SUPABASE_KEY = "sb_publishable_Rn7JXj6rhMNEuYLpJ8ysKw_RbJMoOQs";
// Cloudflare Pages se utiliza para revisar diseños, no para realizar ventas.
const MODO_VISTA_PREVIA = /(^|\.)luxepoint-usa\.pages\.dev$/i.test(location.hostname);
async function apiSupabase(path, options = {}, token = null) {
  if (MODO_VISTA_PREVIA && (String(options.method || 'GET').toUpperCase() !== 'GET' || token || !/^\/rest\/v1\/(productos|categorias)(\?|$)/.test(path))) {
    throw new Error('Vista previa: solo se permite consultar el catálogo público.');
  }
  const res = await fetch(SUPABASE_URL + path, {cache:'no-store', ...options, headers:{apikey:SUPABASE_KEY, ...(token ? {Authorization:'Bearer '+token} : {}), 'Content-Type':'application/json', ...options.headers}});
  const raw=await res.text(); let data=null; if(raw){try{data=JSON.parse(raw);}catch{throw new Error('Respuesta inválida del servidor');}}
  if(!res.ok)throw new Error(data?.message || data?.msg || data?.error_description || 'Error de conexión ('+res.status+')');
  return data;
}
function imagenSegura(value){const fallback='img/luxepoint.png';try{const s=String(value||''); if(s.startsWith('img/')){const u=new URL(s,location.href);const base=new URL('img/',location.href);if(u.origin===base.origin&&u.pathname.startsWith(base.pathname))return u.href;}const u=new URL(s);if(u.protocol==='https:')return u.href;}catch{}return fallback;}
