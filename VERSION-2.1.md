# LuxePoint 2.1 — sincronización automática
- Supabase Realtime escucha INSERT, UPDATE y DELETE de public.productos y public.categorias. El evento solo desencadena una consulta del catálogo público por REST; no se utiliza su contenido como datos.
- Cada 30 segundos (pestaña visible), al recuperar el foco o al volver la conexión, se consulta el catálogo como respaldo. Esto cubre cambios que RLS no notifica, interrupciones del WebSocket y errores de imágenes durante un despliegue.
- Se mantienen filtros, favoritos, posición y carrito. El carrito se revalida frente a precios o existencias: cantidades imposibles y productos no disponibles se ajustan, con aviso. Las actualizaciones de datos esperan mientras se completa el checkout, y se revalidan en el envío del pedido.
- Categorías: las etiquetas y nuevas categorías se sincronizan desde Supabase. La tarjeta dinámica usa la primera imagen disponible de su categoría; las tarjetas diseñadas a medida conservan su estilo.
- Cada 30 segundos se consulta el HTML desplegado del sitio sin caché. Compara la versión y las referencias de recursos estáticos, y posteriormente la huella del HTML obtenido del servidor para detectar cambios incluso sin aumento de versión. Si cambia, se carga la versión nueva en un momento seguro: no hay recarga con carrito, detalle, menú, checkout o campo de edición abierto. Se recuperan filtros y desplazamiento. La comprobación no depende de la API de GitHub.
- En futuros cambios a JS/CSS, conservar la práctica de incrementar los parámetros ?v= de los recursos en index.html y actualizar el meta luxepoint-version al publicar una versión nueva. Un cambio HTML se detecta directamente, incluso si no se modifica ese meta. Las fotos nuevas no requieren recarga completa: se vuelven a intentar si el servidor todavía no las ha desplegado.
- SDK oficial Supabase JS fijado en 2.120.0, cargado asíncronamente desde jsDelivr. Si no está disponible, la sincronización REST sigue funcionando.
- RLS y permisos de escritura no se modificaron; la publicación Realtime solo incluye las dos tablas de catálogo. No se publican pedidos ni administradores.

## Verificación
Abrir dos pestañas del catálogo; cambiar un producto desde administración y comprobar la segunda sin recargar. No probar pedidos reales en Cloudflare. Simular cambio de versión HTML y verificar que la navegación se restaura. 
## Reversión
Respaldo Git: respaldo-antes-2-1-2026. Restaurar archivos desde ese commit si es necesario; para desactivar la publicación de las tablas, `ALTER PUBLICATION supabase_realtime DROP TABLE public.productos, public.categorias;` (solo si no hay otros consumidores).

## Configuración aplicada
La publicación existente se amplió mediante `ALTER PUBLICATION supabase_realtime ADD TABLE public.productos, public.categorias;`. No se recreó la publicación ni se cambiaron las políticas. Se comprobó la conexión Realtime y la sincronización mediante `node tests/sync.test.cjs`.
