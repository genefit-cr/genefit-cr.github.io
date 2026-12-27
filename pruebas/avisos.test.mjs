// Avisos a la coach: registro y entreno terminado, por ntfy (sin nombres) y dentro de Genefit.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
const NM = new URL('./node_modules/firebase/', import.meta.url).pathname;
const OUT = new URL('./capturas', import.meta.url).pathname; mkdirSync(OUT, { recursive: true });
const BASE = 'http://127.0.0.1:8080/emulator/v1/projects/genefit-1a52a/databases/(default)/documents';
await fetch(BASE, { method: 'DELETE' });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
const errores = [], ntfy = [], wa = []; let sinRed = false;
async function abrir() {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, serviceWorkers: 'block' });
  await ctx.route(u => !/^http:\/\/(127\.0\.0\.1|localhost):/.test(u.href), r => {
    const u = r.request().url();
    if (u.startsWith('https://ntfy.sh/')) { if (sinRed) return r.abort(); ntfy.push(JSON.parse(r.request().postData())); return r.fulfill({ status: 200, body: '{}' }); }
    if (u.startsWith('https://script.google.com/')) { wa.push(JSON.parse(r.request().postData())); return r.fulfill({ status: 200, body: 'ok' }); }
    return u.startsWith('https://www.gstatic.com/firebasejs/') ? r.fulfill({ path: NM + u.split('/').pop(), contentType: 'text/javascript' }) : r.abort();
  });
  const p = await ctx.newPage(); p.setDefaultTimeout(15000);
  p.on('pageerror', e => errores.push(e.message));
  await p.goto('http://localhost:8766/'); await p.waitForFunction(() => S.listo); return p;
}
const cuantos = async (texto, n) => { for (let i = 0; i < 50 && ntfy.filter(m => m.message.includes(texto)).length < n; i++) await new Promise(r => setTimeout(r, 100)); await new Promise(r => setTimeout(r, 400)); assert.equal(ntfy.filter(m => m.message.includes(texto)).length, n, `avisos «${texto}»`); };
const ver = (p, t) => p.getByText(t, { exact: false }).first().waitFor();
const entrenar = p => p.evaluate(() => { iniciar('libre'); S.ses.ejercicios.push({ k: uid(), nombre: 'Curl con barra', modo: 'kg', desc: 0, sig: false, nota: '', sets: [{ kg: 20, reps: 10, ok: true, t: 'n' }] }); abrirTerminar(); });
try {
  const C = await abrir();
  await C.evaluate(async () => { const r = await S.auth.createUserWithEmailAndPassword('avisos@genefit.test', 'Pesas-2026!'); await S.db.doc('config/coach').set({ uid: r.user.uid, nombre: 'Gene' }); });
  await ver(C, 'Mis clientes');
  const caja = C.locator('details.card', { hasText: 'Avisos de registros y entrenos' });
  await caja.getByRole('button', { name: 'Activar', exact: true }).click(); await ver(C, 'se suscriba al mismo tema');
  await caja.screenshot({ path: OUT + '/avisos-panel.png' });
  // Registro
  const K = await abrir();
  await K.getByText('Soy nuevo: crear cuenta').click(); await K.fill('#anom', 'Ana Prueba'); await K.fill('#amail', 'ana.avisos@genefit.test');
  await K.getByRole('radio', { name: 'Mujer' }).click(); await K.fill('#aclave', 'Pesas-2026!'); await K.click('#abtn');
  await ver(C, 'Nuevo cliente: Ana Prueba'); await cuantos('Se registró un cliente nuevo', 1);
  const id = await K.evaluate(() => S.me);
  await C.evaluate(i => S.db.doc('acceso/' + i).set({ autorizado: true }), id); await K.waitForTimeout(800);
  // Entreno terminado
  await entrenar(K); await K.click('#btnGuardar');
  await ver(C, 'Ana Prueba terminó su entreno'); await C.screenshot({ path: OUT + '/avisos-entreno.png' });
  await cuantos('terminó su entreno', 1);
  // Corregir un entreno viejo no avisa
  await K.waitForFunction(() => !S.ses && S.hist.length === 1);
  await K.evaluate(() => { cerrarHoja(); editarEntreno(S.hist[0].id); abrirTerminar(); }); await K.click('#btnGuardar'); await ver(K, 'Cambios guardados');
  await cuantos('terminó su entreno', 1);
  // Si el aviso no sale por falta de señal, se envía después
  sinRed = true; await entrenar(K); await K.click('#btnGuardar'); await K.waitForFunction(() => ls.get('gf-avisos', []).length === 1);
  sinRed = false; await K.evaluate(() => dispatchEvent(new Event('online'))); await cuantos('terminó su entreno', 2);
  assert.equal(await K.evaluate(() => ls.get('gf-avisos', []).length), 0);
  assert.ok(!ntfy.some(m => /Ana|Curl/.test(JSON.stringify(m))), 'ntfy no lleva nombres ni datos');
  // WhatsApp: registro y dos entrenos; el ingreso no se repite recién registrado, sí al volver otro día
  const tipos = () => wa.map(m => m.tipo).join();
  assert.equal(tipos(), 'registro,entreno,entreno');
  assert.ok(wa.every(m => m.sesion.split('.').length === 3));
  await K.evaluate(async () => { await S.db.doc(BASE()).update({ alta: Date.now() - 864e5 }); ls.set('gf-ingreso-' + S.me, 0); });
  await K.reload(); await K.waitForFunction(() => S.perfil); await K.waitForTimeout(800); assert.equal(tipos(), 'registro,entreno,entreno,ingreso');
  await K.reload(); await K.waitForFunction(() => S.perfil); await K.waitForTimeout(800); assert.equal(tipos(), 'registro,entreno,entreno,ingreso', 'no se repite antes de 4 horas');
  assert.deepEqual(errores, []);
  console.log('avisos: TODO BIEN');
} catch (e) { console.error('avisos: FALLÓ', e, errores); process.exitCode = 1; }
await b.close();
