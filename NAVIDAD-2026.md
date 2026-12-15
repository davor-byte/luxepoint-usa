# LuxePoint USA — Holiday Edit 2026

## Revisión
Descarga el ZIP de la rama navidad-luxepoint, descomprímelo y abre la carpeta con VS Code. Inicia Live Server desde index.html o ejecuta `python -m http.server 8000` en la carpeta y abre http://localhost:8000. La vista usa el mismo catálogo real de Supabase; no registres pedidos de prueba sin intención.

## Cambios
Portada editorial con fotos existentes del catálogo, fondo SVG de ciudad nocturna con pino, luces y regalos, paleta vino/dorado/azul marino/crema, navegación con botón de búsqueda, seis categorías, hasta cuatro ofertas destacadas ordenadas por descuento (solo activas, válidas y con stock), banner de fiestas, información de compra y pie de página. Responsive y sin dependencias nuevas. Se mantienen filtros, favoritos, detalle, carrito, pedidos y administración. No se crean precios ficticios ni promociones en la base de datos. No se añade newsletter ni se prometen políticas de envío/devolución no confirmadas.

## Respaldo
Rama respaldo-antes-navidad-2026 (commit 39803a5336d0eb7e977befa5844e7d94e046f532). El respaldo es del repositorio, no de la base de datos. No se hicieron cambios a Supabase ni a la versión publicada.

## Comprobaciones
Sintaxis JS, referencias de IDs, existencia de recursos, selección de ofertas incluyendo exclusión de agotados y rebajas inválidas, comparación de funciones de carrito/pedido/filtro/carga y archivos de administración con la versión estable. Pendiente revisión visual en navegador real y móvil. Cuando se apruebe, integrar el PR a main; para retirar el tema, revertir ese PR (no tocar los datos).
