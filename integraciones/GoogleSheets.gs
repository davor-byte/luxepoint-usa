/** @OnlyCurrentDoc */
const LP_URL='https://pevtpwlltsfbrsnirphf.supabase.co/rest/v1/rpc/sheets_snapshot';
const LP_PUBLIC_KEY="sb_publishable_Rn7JXj6rhMNEuYLpJ8ysKw_RbJMoOQs";
const LP_PROP='LUXEPOINT_REPORT_KEY';
const LP_TABS=[
 ['Inventario','inventario',['Producto','Categoría','Activo','Stock','Precio normal (S/)','Oferta (S/)','Oferta activa','Precio vigente (S/)','Costo unitario (S/)','Margen unitario bruto (S/)','Umbral','Disponibilidad'],[5,6,8,9,10]],
 ['Pedidos','pedidos',['Referencia','Creado (Perú)','Pagado (Perú)','Estado','Método','Total (S/)'],[6]],
 ['Ventas','detalle',['Referencia','Mes','Estado','Producto','Unidades','Precio unitario (S/)','Costo histórico (S/)','Subtotal (S/)','Margen bruto (S/)'],[6,7,8,9]],
 ['Ganancias','resumen',['Mes de creación','Ventas confirmadas (S/)','Margen bruto conocido (S/)','Ingresos con costo (S/)','Unidades sin costo histórico','Pedidos confirmados','Pendientes','Cancelados'],[2,3,4]],
 ['Ranking','ranking',['Mes de creación','Producto','Unidades vendidas','Ventas (S/)'],[4]],
 ['Alertas','alertas',['Producto','Categoría','Stock','Umbral','Alerta'],[]]
];
function onOpen(){SpreadsheetApp.getUi().createMenu('LuxePoint').addItem('Configurar sincronización','configurarLuxePoint').addItem('Sincronizar ahora','actualizarAhoraLuxePoint').addSeparator().addItem('Detener sincronización','detenerLuxePoint').addToUi();}
function configurarLuxePoint(){
 const ui=SpreadsheetApp.getUi(),p=PropertiesService.getUserProperties();
 const r=ui.prompt('Conectar LuxePoint','Pega la clave exclusiva de reportes generada desde el panel de LuxePoint. No es tu contraseña.',ui.ButtonSet.OK_CANCEL);
 if(r.getSelectedButton()!==ui.Button.OK)return;
 const key=r.getResponseText().trim();
 if(!/^[a-f0-9]{64}$/.test(key)){ui.alert('La clave de reportes no es válida.');return;}
 const previous=p.getProperty(LP_PROP);
 p.setProperty(LP_PROP,key);
 try{if(!sincronizarLuxePoint())throw Error('Sincronización ocupada');const triggers=ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==='sincronizarLuxePoint');if(!triggers.length){ScriptApp.newTrigger('sincronizarLuxePoint').timeBased().everyMinutes(5).create();}else{triggers.slice(1).forEach(t=>ScriptApp.deleteTrigger(t));}ui.alert('Conexión correcta. Los reportes se actualizarán automáticamente cada cinco minutos.');}
 catch(err){if(previous)p.setProperty(LP_PROP,previous);else p.deleteProperty(LP_PROP);ui.alert('No se pudo conectar. Revisa que la clave sea vigente y que Google haya autorizado la ejecución.');}
}
function detenerLuxePoint(){
 const ui=SpreadsheetApp.getUi();if(ui.alert('Detener sincronización','Se conservarán los datos existentes. Revoca también la clave desde el panel para invalidar el acceso.',ui.ButtonSet.YES_NO)!==ui.Button.YES)return;
 ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==='sincronizarLuxePoint').forEach(t=>ScriptApp.deleteTrigger(t));
 PropertiesService.getUserProperties().deleteProperty(LP_PROP);ui.alert('Sincronización detenida.');
}
function actualizarAhoraLuxePoint(){try{const ok=sincronizarLuxePoint();SpreadsheetApp.getUi().alert(ok?'Reportes actualizados.':'Ya se está actualizando.');}catch(e){SpreadsheetApp.getUi().alert('No se pudo actualizar. Comprueba la conexión en LuxePoint.');}}
function lpSafeCell(v){if(v===null||v===undefined)return '';if(typeof v==='string'&&/^[\s]*[=+\-@]/.test(v))return "'"+v;return v;}
function lpWrite(ss,name,head,data,money,headerRow=1){
 const sheet=ss.getSheetByName(name)||ss.insertSheet(name);
 const oldRows=sheet.getLastRow(),oldCols=sheet.getLastColumn(),rows=[head,...data].map(r=>r.map(lpSafeCell));
 if(sheet.getMaxRows()<rows.length+headerRow-1)sheet.insertRowsAfter(sheet.getMaxRows(),rows.length+headerRow-1-sheet.getMaxRows());
 if(sheet.getMaxColumns()<head.length)sheet.insertColumnsAfter(sheet.getMaxColumns(),head.length-sheet.getMaxColumns());
 sheet.getRange(headerRow,1,rows.length,head.length).setValues(rows);
 const end=headerRow+rows.length-1;
 if(oldRows>end)sheet.getRange(end+1,1,oldRows-end,Math.max(oldCols,head.length)).clearContent();
 if(oldRows===0||oldRows!==end||sheet.getFrozenRows()!==headerRow){
   sheet.setFrozenRows(headerRow);sheet.getRange(headerRow,1,1,head.length).setBackground('#173e30').setFontColor('#ffffff').setFontWeight('bold').setWrap(true);sheet.setRowHeight(headerRow,42);
   sheet.setColumnWidths(1,head.length,145);sheet.setColumnWidth(1,name==='Pedidos'||name==='Ventas'?265:270);
   if(data.length)money.forEach(col=>sheet.getRange(headerRow+1,col,data.length,1).setNumberFormat('"S/ " #,##0.00'));
 }
 return sheet;
}
function sincronizarLuxePoint(){
 const lock=LockService.getScriptLock();if(!lock.tryLock(5000))return false;
 try{
  const key=PropertiesService.getUserProperties().getProperty(LP_PROP);
  if(!key||!/^[a-f0-9]{64}$/.test(key))throw Error('Sin clave de reportes.');
  const ss=SpreadsheetApp.getActiveSpreadsheet();
  if(!ss)throw Error('Este script debe estar vinculado a la hoja.');
  const res=UrlFetchApp.fetch(LP_URL,{method:'post',contentType:'application/json',headers:{apikey:LP_PUBLIC_KEY},payload:JSON.stringify({p_token:key}),muteHttpExceptions:true,followRedirects:false,validateHttpsCertificates:true});
  if(res.getResponseCode()!==200)throw Error('No se pudo consultar el reporte.');
  const snap=JSON.parse(res.getContentText());
  if(snap.version!==1||typeof snap.generado!=='string'||!Array.isArray(snap.totales)||snap.totales.length!==5)throw Error('Formato de reporte no válido.');
  LP_TABS.forEach(([name,k,head])=>{if(!Array.isArray(snap[k])||!snap[k].every(r=>Array.isArray(r)&&r.length===head.length))throw Error('Formato de reporte no válido: '+name);});
  // Se validan todos los datos antes de tocar las hojas. La marca de actualización se escribe al finalizar.
  LP_TABS.forEach(([name,k,head,money])=>{const rows=name==='Ventas'?snap[k].filter(r=>['pagado','enviado','entregado'].includes(r[2])):snap[k];lpWrite(ss,name,head,rows,money);});
  const dashboard=lpWrite(ss,'Dashboard',['Indicador','Valor'],[
    ['Productos activos',snap.totales[0]],['Unidades disponibles',snap.totales[1]],['Alertas de stock',snap.totales[2]],['Pedidos registrados',snap.totales[3]],['Ventas confirmadas acumuladas (S/)',snap.totales[4]],
    ['Margen bruto','Antes de envío, comisiones e impuestos. Costos faltantes no son cero.'],['Periodo','Histórico por mes de creación en Perú.'],['Estado','Actualización correcta.'],['Última actualización (Perú)',snap.generado]],[]);
  dashboard.setColumnWidth(1,320);dashboard.setColumnWidth(2,420);dashboard.getRange('B6').setNumberFormat('"S/ " #,##0.00');dashboard.getRange('B7:B9').setWrap(true);dashboard.setRowHeights(7,3,48);
  const g=ss.getSheetByName('Ganancias');
  if(snap.resumen.length&&dashboard.getCharts().length===0){
   try{dashboard.insertChart(dashboard.newChart().setChartType(Charts.ChartType.COLUMN).addRange(g.getRange(1,1,13,3)).setNumHeaders(1).setOption('title','Ventas y margen por mes (últimos 12)').setOption('legend',{position:'bottom'}).setPosition(2,4,0,0).build());}catch(e){/* Gráfico opcional: no impide sincronizar. */}
  }
  SpreadsheetApp.flush();
  return true;
 }finally{lock.releaseLock();}
}