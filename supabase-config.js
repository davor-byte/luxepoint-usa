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
const FOTOS_OPTIMIZADAS = {"img/perfumes/Set perfume Polo Club 90 ML.jpeg": "img/optim/3bda56a81189.webp", "img/zapatillas/Nike_zoom_blanca.jpeg": "img/optim/f78ac5b8d0ed.webp", "img/perfumes/Set perfume Ralph Lauren de 15 ML.jpeg": "img/optim/eeb30d9e915a.webp", "img/termos/ST_celeste_pastl.jpeg": "img/optim/a0146f1c1d81.webp", "img/carteras/Cartera intensamente reversible.jpeg": "img/optim/4201a11def01.webp", "img/carteras/Cartera Victoria secret.jpeg": "img/optim/bd96e485198d.webp", "img/termos/ST_rosa.jpeg": "img/optim/8bc7b33f7532.webp", "img/carteras/Cartera_tommy_roja.jpeg": "img/optim/4e10774489f3.webp", "img/termos/ST_crema.jpeg": "img/optim/790fad6dc22f.webp", "img/carteras/Crossbody  Calvin Klein.jpeg": "img/optim/59f04700bd73.webp", "img/termos/ST_verde_claro.jpeg": "img/optim/70e1b1d07932.webp", "img/zapatillas/Nike_p6000.jpeg": "img/optim/7c013c5f717f.webp"};
function imagenSegura(value){const fallback='img/luxepoint.png';try{const original=String(value||''); const s=Object.hasOwn(FOTOS_OPTIMIZADAS,original)?FOTOS_OPTIMIZADAS[original]:original; if(s.startsWith('img/')){const u=new URL(s,location.href);const base=new URL('img/',location.href);if(u.origin===base.origin&&u.pathname.startsWith(base.pathname))return u.href;}const u=new URL(s);if(u.protocol==='https:')return u.href;}catch{}return fallback;}
