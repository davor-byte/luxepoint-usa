# Optional integration test, requires Python Playwright, Chromium, Pillow, openpyxl.
from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
import tempfile
from playwright.sync_api import sync_playwright
from PIL import Image
from openpyxl import load_workbook
root=Path(__file__).resolve().parents[1]
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
with tempfile.TemporaryDirectory() as temp, sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    context=b.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,accept_downloads=True)
    page=context.new_page()
    errors=[]; requests=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('request',lambda r:requests.append(r.url))
    page.on('dialog',lambda dialog:dialog.accept())
    page.goto(f'http://127.0.0.1:{server.server_port}/admin.html')
    assert page.locator('#form-login').is_hidden()
    page.locator('#demo').click()
    assert page.locator('#kpi-productos').inner_text()=='4'
    assert page.locator('#kpi-stock').inner_text()=='2'
    assert '487' in page.locator('#kpi-ventas').inner_text()
    assert '94' in page.locator('#kpi-ganancia').inner_text()
    assert page.locator('#ranking').inner_text().startswith('Set Polo Gold')
    page.locator('#lista-productos input[type=checkbox]').nth(0).check()
    page.locator('#lista-productos input[type=checkbox]').nth(1).check()
    page.locator('#lote-precio').fill('180')
    page.locator('#lote-oferta').fill('120')
    page.locator('#lote-accion').select_option('activar')
    page.locator('#aplicar-lote').click()
    assert '2 productos actualizados' in page.locator('#mensaje').inner_text()
    assert '120' in page.locator('.producto').first.inner_text()
    page.locator('.producto button').first.click()
    page.locator('#costo').fill('90')
    assert '30' in page.locator('#margen-editor').inner_text()
    image=Path(temp)/'test.jpg';Image.new('RGB',(2200,1600),(78,132,120)).save(image)
    page.locator('#foto').set_input_files(str(image))
    page.wait_for_function("document.querySelector('#foto-info').textContent.includes('Lista para guardar')")
    page.locator('#form-producto button').first.click()
    assert 'guardados' in page.locator('#mensaje').inner_text()
    assert '90' in page.locator('.producto').first.inner_text()
    page.locator('#filtrar-pedidos').select_option('pendiente')
    page.get_by_role('button',name='Marcar pagado').click()
    assert page.locator('#lista-pedidos').inner_text().startswith('No hay')
    page.locator('#filtrar-pedidos').select_option('pagado')
    page.get_by_role('button',name='Marcar enviado').first.click()
    page.locator('#filtrar-pedidos').select_option('enviado')
    page.get_by_role('button',name='Marcar entregado').click()
    assert page.locator('#lista-pedidos').inner_text().startswith('No hay')
    with page.expect_download() as d:
        page.locator('#exportar-pedidos').click()
    f=Path(temp)/d.value.suggested_filename;d.value.save_as(f)
    w=load_workbook(f);assert w.sheetnames==['Resumen','Pedidos','Detalle','Más vendidos','Inventario actual']
    assert w['Resumen']['B2'].value==576
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    assert not errors,errors
    assert not any('supabase.co' in url for url in requests),requests
    page.screenshot(path=str(root/'admin-mobile-test.png'),full_page=True)
    page.locator('#salir').click();assert page.locator('#login').is_visible()
    page.locator('#demo').click();assert page.locator('#kpi-productos').inner_text()=='4'
    b.close()
print('UI móvil: demo, lote, imagen, costo, estados, stock, Excel y aislamiento verificados.')
server.shutdown()
