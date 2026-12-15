# LuxePoint 2.0 — primera etapa

Respaldo estable: rama `respaldo-estable-2026-12-14`, commit `7a7f4550b268b1e7e71b75aab038b154308071ce`. Incluye código e imágenes, no los datos de Supabase. La rama principal se conserva hasta revisar esta actualización.

## Funcionalidades
- Buscador sin distinción de mayúsculas o acentos, filtros de precio máximo y disponibilidad, orden por precio, nombre y descuento. Se ejecutan en el navegador sobre el catálogo ya cargado; no generan consultas extra por pulsación.
- Ofertas y favoritos locales (no requieren cuenta).
- Tarjetas con categoría, última unidad y detalle con fotografía actual, descripción, precio y enlace compartible.
- Controles + y − en el carrito, ahorro por descuentos y aviso de que el carrito no reserva existencias.
- Panel administrativo: indicadores de catálogo, pedidos confirmados/pendientes por mes de creación (hora de Perú), exportación CSV de pedidos e inventario compatible con Excel, vista previa de imagen.
- Sin cambios de esquema, precios, stock ni políticas de Supabase.

## Verificación manual antes de integrar
1. Abrir la rama en un servidor estático local (no abrir HTML como archivo). Verificar las seis categorías, menú, ofertas, favoritos y búsqueda.
2. Abrir detalle y enlace compartido; comprobar móvil y escritorio. Confirmar +/− y límites de stock.
3. Acceder con un administrador existente, consultar reportes y abrir CSV; verificar que el usuario anónimo no tiene acceso.
4. Verificar flujo WhatsApp con un pedido controlado y cancelarlo si no es real. No confirmar pagos ficticios.
5. Si se publica, verificar el despliegue de GitHub Pages y forzar recarga. Si hubiera un problema, revertir el PR; no sobrescribir datos de Supabase.

## Siguiente etapa
Variantes por talla/color, galería con varias fotos, campañas editables, costos y ganancias privadas, reservas de stock con expiración, protección antispam, cupones y seguimiento. Requieren diseño de base de datos y pruebas de concurrencia y seguridad. No habilitados en esta versión.
