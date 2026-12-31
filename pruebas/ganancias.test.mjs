// Prueba de ganancias.html: los pagos que confirma la coach aparecen solos y nadie más los ve.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
const NM = new URL('./node_modules/firebase/', import.meta.url).pathname;
const OUT = new URL('./capturas', import.meta.url).pathname; mkdirSync(OUT, { recursive: true });
await fetch('http://127.0.0.1:8080/emulator/v1/projects/genefit-1a52a/databases/(default)/documents', { method: 'DELETE' });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
const errores = [];
async function abrir(ruta) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, serviceWorkers: 'block' });
  await ctx.route(u => !u.href.startsWith('http://127.0.0.1:') && !u.href.startsWith('http://localhost:8766/'), r => {
    const u = r.request().url();
    return u.startsWith('https://www.gstatic.com/firebasejs/') ? r.fulfill({ path: NM + u.split('/').pop(), contentType: 'text/javascript' }) : r.abort();
  });
  const p = await ctx.newPage();
  p.on('pageerror', e => errores.push(e.message));
  p.on('console', m => { if (/Content Security Policy|permission-denied/.test(m.text()) && !/cleardot\.gif/.test(m.text())) errores.push(m.text()); });
  await p.goto('http://localhost:8766/' + ruta); return p;
}
const ver = (p, t) => p.getByText(t, { exact: false }).first().waitFor({ timeout: 15000 });
const tile = (p, n) => p.locator('.tile', { hasText: n }).locator('b').innerText();
const num = s => +s.replace(/[^\d−-]/g, '').replace('−', '-');
const espera = async (f, v) => { for (let i = 0; i < 50 && await f().catch(() => null) !== v; i++) await new Promise(r => setTimeout(r, 200)); assert.equal(await f(), v); };
try {
  const C = await abrir('');
  await C.waitForFunction(() => S.listo);
  await C.evaluate(async () => { const r = await S.auth.createUserWithEmailAndPassword('admin@genefit.test', 'Pesas-2026!'); await S.db.doc('config/coach').set({ uid: r.user.uid, nombre: 'Gene' }); });
  const K = await abrir('');
  await K.waitForFunction(() => S.listo);
  const cid = await K.evaluate(async () => { const r = await S.auth.createUserWithEmailAndPassword('ana@genefit.test', 'Pesas-2026!'); const t = Date.now();
    await S.db.doc('clientes/' + r.user.uid).set({ alias: 'Ana <b>Prueba</b>', alta: t, compartir: false, v: 2, ses: { compradas: 0, log: [], paq: [{ id: 'p1', t, c: 4, m: 'sinpe' }, { id: 'p2', t, c: 0, m: 'efectivo', pl: 'eva' }, { id: 'p3', t, c: 9, m: 'sinpe' }] } }); return r.user.uid; });
  await C.waitForFunction(id => S.modo === 'coach' && S.cliListos && S.accListos && S.clientes.some(c => c.id === id), cid);
  const pagos = () => C.evaluate(async () => (await S.db.collection('privado/' + S.me + '/pagos').get()).size);
  await C.waitForTimeout(1500); assert.equal(await pagos(), 0, 'una compra sin confirmar no cuenta');
  await C.evaluate(id => { const c = S.clientes.find(x => x.id === id); confDe(c, sesCli(c).paq.find(x => x.id === 'p1')).dias = [0, 2]; return aceptarCompra(id, 'p1'); }, cid); await C.waitForTimeout(500);
  await C.evaluate(id => aceptarCompra(id, 'p2'), cid); await C.waitForTimeout(500);
  await C.evaluate(id => registrarPlan(id, 'rut', { dataset: { ok: 1 } }), cid);
  await espera(pagos, 3);
  await C.evaluate(() => irA('pagos')); await C.getByRole('link', { name: 'Ganancias' }).click();
  await ver(C, 'Quién depositó'); await espera(async () => num(await tile(C, 'Depositado')), 128000);
  assert.equal(await C.locator('td b b').count(), 0, 'el nombre no se interpreta como HTML');
  // Gasto y margen
  await C.getByText('Anotar un gasto').click(); await C.fill('form[data-f=gasto] [name=nota]', 'Alquiler'); await C.fill('form[data-f=gasto] [name=monto]', '32000'); await C.getByRole('button', { name: 'Guardar gasto' }).click();
  await espera(async () => num(await tile(C, 'Ganancia')), 96000); assert.equal(await tile(C, 'Margen'), '75 %');
  // Si llega un dato con el formulario abierto, no se cierra ni se borra lo escrito
  const cuadro = () => C.evaluate(() => { const f = document.querySelector('form[data-f=ingreso]'); return [f.closest('details').open, f.quien.value]; });
  await C.getByText('Anotar un depósito a mano').click(); await C.evaluate(() => programar()); assert.deepEqual(await cuadro(), [true, '']);
  await C.fill('[name=quien]', 'Luis'); await C.evaluate(() => { document.activeElement.blur(); programar(); }); await C.waitForTimeout(400); assert.deepEqual(await cuadro(), [true, 'Luis']);
  await C.fill('[name=quien]', ''); await C.getByText('Anotar un depósito a mano').click();
  // Depósito a mano, no contar y seguimiento
  await C.getByText('Anotar un depósito a mano').click(); await C.fill('[name=quien]', 'Luis'); await C.fill('form[data-f=ingreso] [name=monto]', '10000'); await C.getByRole('button', { name: 'Guardar depósito' }).click();
  await espera(async () => num(await tile(C, 'Depositado')), 138000);
  await C.getByRole('button', { name: 'No contar' }).first().click(); await ver(C, 'Volver a contar');
  assert.ok(num(await tile(C, 'Depositado')) < 138000);
  await C.getByRole('button', { name: 'Volver a contar' }).click(); await espera(async () => num(await tile(C, 'Depositado')), 138000);
  await C.locator('[data-a=rev]').first().check(); await ver(C, '1 de 2 revisados');
  await C.locator('[data-a=nota]').first().fill('Llamar el lunes'); await C.locator('[data-a=nota]').first().blur(); await ver(C, 'Guardado');
  await C.waitForTimeout(600); await C.reload(); await ver(C, '1 de 2 revisados');
  assert.equal(await C.locator('[data-a=nota]').first().inputValue(), 'Llamar el lunes');
  assert.ok(await C.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'cabe en el celular');
  // Anular una compra y eliminar al cliente
  await C.goto('http://localhost:8766/'); await C.waitForFunction(id => S.cliListos && S.accListos && S.clientes.some(c => c.id === id), cid);
  await C.evaluate(id => anularCompra(id, 'p1', { dataset: { ok: 1 } }), cid); await C.waitForTimeout(2500);
  await C.evaluate(id => eliminarCliente(id, { dataset: { ok: 1 } }), cid); await C.waitForTimeout(1500);
  await C.goto('http://localhost:8766/ganancias.html'); await ver(C, 'Quién depositó'); await espera(async () => num(await tile(C, 'Depositado')), 90000);
  // Un cliente no entra
  await K.goto('http://localhost:8766/ganancias.html'); await ver(K, 'Esta página es privada');
  assert.equal(await K.evaluate(async u => { try { await S.db.collection('privado/' + u + '/pagos').get(); return 'leyó'; } catch (e) { return e.code; } }, await C.evaluate(() => S.me)), 'permission-denied');
  // Captura con datos inventados
  await C.evaluate(() => { const h = Date.now(), D = 864e5, P = (id, alias, t, tipo, c, monto, medio) => ({ id, cid: alias, alias, t, tipo, c, monto, medio, estado: 'ok' });
    subs.forEach(f => f()); S.pagos = [P('1', 'Mariana (ejemplo)', h - 3 * D, 'eva', 0, 50000, 'sinpe'), P('2', 'Andrés (ejemplo)', h - 9 * D, 'ses', 4, 48000, 'efectivo'), P('3', 'Sofía (ejemplo)', h - 29 * D, 'rut', 0, 30000, 'sinpe'), P('4', 'Mariana (ejemplo)', h - 33 * D, 'eva', 0, 50000, 'sinpe'), P('5', 'Diego (ejemplo)', h - 45 * D, 'rut', 0, 30000, 'sinpe')];
    S.mios = [{ id: 'g', k: 'gasto', t: h - 5 * D, monto: 25000, nota: 'Alquiler del espacio' }]; pintar(); });
  await C.screenshot({ path: OUT + '/ganancias.png', fullPage: true });
  assert.deepEqual(errores, []); console.log('Ganancias OK');
} catch (e) { errores.push(e.message); console.log('FALLA ganancias:', e.stack, errores); for (const c of b.contexts()) for (const p of c.pages()) await p.screenshot({ path: OUT + '/ganancias-fallo-' + c.pages().length + b.contexts().indexOf(c) + '.png', fullPage: true }); }
await b.close(); process.exit(errores.length ? 1 : 0);
