// Reporte del mes: el programa que manda el correo (avisos-correo/Reportes.gs), con Google simulado, y luego lo que calcula y muestra la app.
// Se corre con:  bash pruebas/correr.sh reportes.test.mjs
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import vm from 'node:vm';
import { chromium } from 'playwright';
const NM = new URL('./node_modules/firebase/', import.meta.url).pathname, OUT = new URL('./capturas', import.meta.url).pathname; mkdirSync(OUT, { recursive: true });
const props = new Map([['DESTINOS', 'coach@genefit.test']]), correos = [], DOCS = {}, D = 864e5; let ahora = 0, cuota = 100;
class Reloj extends Date { constructor(...a) { a.length ? super(...a) : super(ahora); } static now() { return ahora; } }
const ctx = vm.createContext({ console: { warn(x) { throw new Error(x); }, log() {} }, Date: Reloj,
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props.get(k) ?? null, setProperty: (k, v) => props.set(k, v), deleteProperty: k => props.delete(k), getProperties: () => Object.fromEntries(props), getKeys: () => [...props.keys()] }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }, ContentService: { createTextOutput: t => t },
  Utilities: { base64DecodeWebSafe: t => Buffer.from(t, 'base64url'), newBlob: (b, tipo, nombre) => ({ getDataAsString: () => b.toString(), b, tipo, nombre }) },
  MailApp: { sendEmail: m => { correos.push(m); cuota--; }, getRemainingDailyQuota: () => cuota },
  UrlFetchApp: { fetch: (u, o) => { const [col, id] = u.split('/').slice(-2), p = o.headers.Authorization.split('.'), uid = JSON.parse(Buffer.from(p[1], 'base64url')).user_id, d = DOCS[col + '/' + id], ok = p[2] === 'buena' && (uid === id || uid === 'coach') && d;
    return { getResponseCode: () => ok ? 200 : 403, getContentText: () => JSON.stringify({ fields: d }) }; } } });
for (const f of ['Codigo.gs', 'Recordatorios.gs', 'Reportes.gs', 'ReportePDF.gs']) vm.runInContext(readFileSync(new URL('../avisos-correo/' + f, import.meta.url), 'utf8'), ctx);
const manda = (uid, x, firma = 'buena') => assert.equal(ctx.doPost({ postData: { contents: JSON.stringify({ tipo: 'mes', sesion: 'x.' + Buffer.from(JSON.stringify({ user_id: uid, email: uid + '@genefit.test' })).toString('base64url') + '.' + firma, ...x }) } }), 'ok');
const cr = (dia, h) => Date.UTC(2027, 0, dia, h + 6), corre = t => { ahora = t; const n = correos.length; ctx.recordar(); return correos.length - n; };
props.set('CONTACTO', 'gene@genefit.test'); { const o = ctx.reporteDe({ n: 'A', s: 'f', e: 'a@b.test' }, vm.runInContext('EJEMPLO_MES', ctx)); assert.equal(o.name, 'Génesis · Genefit'); assert.equal(o.replyTo, 'gene@genefit.test'); assert.equal(o.attachments.length, 1); }
const mes = (a, b, x = {}) => ({ a, b, n: 12, min: 540, kg: 30000, pr: 3, sem: 4, pn: 9, sube: [['Press de banca', 40, 45]], med: ['10 entrenos'], ev: [['Constancia', 'Entrenaste 4 de las 4 semanas.']], cierre: 'Vamos por más.', meta: null, ...x });
for (const u of ['laura', 'ana', 'nada', 'apagada']) DOCS['clientes/' + u] = { alias: { stringValue: u[0].toUpperCase() + u.slice(1) + ' Mora' }, sexo: { stringValue: 'f' } };
ahora = cr(3, 12); const A = cr(5, 0) - 31 * D, B = cr(5, 0);
manda('laura', { meses: [mes(A, B)] }, 'falsa'); assert.equal(props.has('M_laura'), false, 'sesión falsa');
manda('laura', { meses: [mes(A, B)] }); manda('ana', { meses: [mes(cr(9, 0) - 31 * D, cr(9, 0), { sube: [['<a href=x>evil.com/x</a>', 1, 2]], ev: [['Hola', 'entra a http://evil.com. Ya']] })] }); manda('nada', { meses: [mes(A, B, { n: 0 })] }); manda('apagada', { off: true, meses: [mes(A, B)] });
assert.equal(corre(cr(4, 23)), 0, 'el mes no se ha cumplido'); assert.equal(corre(cr(5, 7)), 0, 'antes de las 8'); assert.equal(corre(cr(5, 8)), 1, 'solo Laura: ni quien no entrenó ni quien lo apagó'); assert.equal(corre(cr(5, 9)), 0, 'una sola vez');
assert.equal(correos[0].to, 'laura@genefit.test'); assert.equal(correos[0].subject, 'Laura, tu evaluación del mes: 12 entrenos'); assert.match(correos[0].body, /3 más que el mes anterior/);
const pdf = m => Buffer.from(m.attachments[0].b.map(x => { assert.ok(x >= -128 && x < 128); return x & 255; }));
assert.equal(correos[0].attachments[0].tipo, 'application/pdf'); assert.match(pdf(correos[0]).toString('latin1'), /^%PDF-1\.4[^]*Laura[^]*%%EOF\n$/); assert.deepEqual(Object.keys(JSON.parse(props.get('M_laura')).m), [], 'enviado, se borra el resumen');
assert.equal(readFileSync(new URL('../reporte-pdf.js', import.meta.url), 'utf8'), readFileSync(new URL('../avisos-correo/ReportePDF.gs', import.meta.url), 'utf8'), 'las dos copias del PDF son iguales');
assert.equal(corre(cr(9, 8)), 1, 'cada quien en su fecha'); assert.doesNotMatch(correos[1].htmlBody + correos[1].body, /evil\.com|<a href=x|http:\S/, 'sin enlaces ajenos'); assert.doesNotMatch(pdf(correos[1]).toString('latin1'), /evil\.com/);
manda('laura', { meses: [mes(A, B), mes(B, B + 1)] }); assert.equal(corre(cr(10, 9)), 0, 'nunca dos en menos de 20 días');
manda('laura', { meses: [mes(A, B), mes(B, B + 31 * D)] }); cuota = 50; assert.equal(corre(B + 31 * D + 9 * 36e5), 0, 'deja correos para recordatorios'); cuota = 100; assert.equal(corre(B + 32 * D + 9 * 36e5), 1, 'sale al día siguiente'); assert.equal(corre(B + 33 * D + 9 * 36e5), 0);
DOCS['acceso/ana'] = { alias: {} }; manda('coach', { cid: 'ana' }); assert.ok(props.has('M_ana')); DOCS['acceso/ana'] = { eliminado: { booleanValue: true } }; props.set('R_ana', '{}'); manda('laura', { cid: 'ana' }); assert.ok(props.has('M_ana'), 'otro cliente no borra'); manda('coach', { cid: 'ana' }); assert.ok(!props.has('M_ana') && !props.has('R_ana'), 'eliminada: se borra');
ctx.probarReporte(); writeFileSync(OUT + '/reporte-correo.html', correos.at(-1).htmlBody); writeFileSync(OUT + '/reporte-ejemplo.pdf', pdf(correos.at(-1)));

/* ---------- La app ---------- */
const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined }), mal = [], av = [];
const igual = (que, dio, esperado) => { if (JSON.stringify(dio) !== JSON.stringify(esperado)) mal.push(`${que}: esperaba ${JSON.stringify(esperado)} y dio ${JSON.stringify(dio)}`); };
async function nueva(nombre) {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'es-CR', timezoneId: 'America/Costa_Rica', serviceWorkers: 'block' });
  await c.route(u => !/^http:\/\/(127\.0\.0\.1|localhost):/.test(u.href), async r => { const u = r.request().url();
    if (u.startsWith('https://www.gstatic.com/firebasejs/')) return r.fulfill({ path: NM + u.split('/').pop(), contentType: 'text/javascript' });
    if (u.startsWith('https://script.google.com/')) { av.push(JSON.parse(r.request().postData())); return r.fulfill({ status: 200, body: 'ok' }); } return r.abort(); });
  const p = await c.newPage(); p.setDefaultTimeout(10000); p.on('pageerror', e => mal.push(`[${nombre}] error JS: ${e.message}`)); await p.goto('http://localhost:8766/'); return p;
}
const ver = (p, t) => p.getByText(t).first().waitFor(), foto = (p, n) => p.screenshot({ path: `${OUT}/reporte-${n}.png`, fullPage: true });
async function cuenta(p, nombre, mail) { await p.getByText('Soy nuevo: crear cuenta').click(); await p.fill('#anom', nombre); await p.fill('#amail', mail); await p.getByRole('radio', { name: 'Mujer' }).click(); await p.fill('#aclave', 'Pesas-2026!'); await p.click('#abtn'); }
const espera = async (que, f) => { for (let i = 0; i < 60; i++) { const x = f(); if (x) return x; await new Promise(r => setTimeout(r, 200)); } mal.push('No llegó: ' + que); return null; };
try {
  const C = await nueva('coach'); await cuenta(C, 'Génesis', 'coach@genefit.test'); await C.getByText('Soy el coach').click(); await ver(C, 'Mis clientes');
  const K = await nueva('laura'); await cuenta(K, 'Laura', 'laura@genefit.test'); await K.waitForFunction(() => S.perfil); const L = await K.evaluate(() => S.me);
  await K.evaluate(() => { ls.set('gf-saludo-' + S.me, true); return S.db.doc(BASE()).update({ ficha: { edad: 30, fecha: Date.now(), tiempo: '1 a 3 años', nivel: 'Intermedio', exp: ['Ninguna'], pat: ['Ninguna'], les: ['Ninguna'] } }); });
  // Cómo se cuentan los meses: con plan, con sesiones, renovando tarde, con una pausa larga y a fin de mes
  igual('Meses', await K.evaluate(() => { const real = Date.now, t = (m, d, h = 15) => new Date(2026, m, d, h).getTime(); Date.now = () => t(11, 20); const f = a => mesesPagos(a).map(p => isoDia(p.a).slice(5) + ' ' + isoDia(p.b).slice(5));
    const r = [f(null), f({ autorizado: true }), f({ sesAprob: { a: { c: 8, t: t(10, 10), v: t(11, 10) } } }), f({ planReg: { a: { t: t(8, 10) }, b: { t: t(9, 13) } }, pagoHasta: t(10, 13) }), f({ planReg: { a: { t: t(8, 1) }, b: { t: t(11, 5) } } }), f({ planReg: { a: { t: t(7, 31) }, b: { t: t(8, 29) } } }), f({ sesAprob: { a: { c: 1, t: t(11, 1), cortesia: true } } })]; Date.now = real; return r; }),
    [[], [], ['11-10 12-10'], ['09-10 10-10', '10-10 11-10', '11-10 12-10'].slice(0, 3), ['09-01 10-01', '12-05 01-05'], ['08-31 09-30', '09-30 10-31'], []]);
  // Pagó hace un mes y un día: hay un mes cumplido
  const pago = await K.evaluate(() => masMeses(new Date().setHours(0, 0, 0, 0), -1) - DIA);
  await C.evaluate(([l, t]) => S.db.doc('acceso/' + l).set({ planReg: { a: { pl: 'rut', t: t + 6e7 }, b: { pl: 'rut', t: Date.now() } }, plan: 'rut', ultPago: Date.now(), pagoHasta: unMesDespues(Date.now()) }), [L, pago]);
  await C.evaluate(async ([l, t]) => { for (const [i, d, p] of [[0, -3, 66], [1, 20, 64]]) await S.db.doc(`clientes/${l}/evaluaciones/e${i}`).set({ fecha: t + d * DIA, peso: p, grasa: 30 - i, estatura: 165 }); }, [L, pago]);
  await K.evaluate(() => S.db.doc(PRIV() + '/medidas/m1').set({ fecha: Date.now(), peso: 77.7 }));
  await K.evaluate(async t => { const E = [[-9, 40], [2, 40], [9, 42.5], [16, 45], [23, 47.5], [25, 47.5]]; for (const [i, [d, k]] of E.entries()) await S.db.doc(BASE() + '/historial/h' + i).set({ fecha: t + d * DIA + 5e7, titulo: 'Prueba', min: 45, volumen: k * 24, series: 3, prs: i > 1 && i < 5 ? ['Press de banca'] : [], detalle: [{ nombre: 'Press de banca', sets: [{ kg: k, reps: 8 }, { kg: k, reps: 8 }] }] }); }, pago);
  await K.waitForFunction(() => S.hist.length === 6 && S.evals.length === 2 && S.acceso?.plan && S.correoCfg !== undefined); await K.evaluate(() => irA('hoy'));
  await ver(K, 'Tu evaluación del mes está lista'); await K.getByRole('button', { name: 'Ver mi evaluación' }).click(); await ver(K, 'Entrenaste 4 de las 4 semanas, 5 veces en total. Fueron 4 más que el mes anterior.'); await ver(K, 'Subiste el peso en 1 ejercicio y rompiste 3 récords personales.'); await ver(K, 'de 40 a 47,5 kg'); await ver(K, 'Tu cuerpo'); await K.waitForTimeout(800); await foto(K, 'cliente');
  await K.getByRole('button', { name: 'Mes siguiente' }).click(); await ver(K, 'Este mes todavía no entrenas'); await K.getByRole('button', { name: 'Volver' }).click(); igual('La tarjeta se va', await K.getByText('Tu evaluación del mes está lista').count(), 0);
  const x = await espera('resumen', () => av.find(x => x.tipo === 'mes' && x.meses.some(m => m.n === 5)));
  if (x) { const m = x.meses.find(m => m.n === 5); igual('Resumen', [m.a, m.pn, m.pr, m.sube, m.cu.slice(0, 2), m.ev.length, m.semanas.map(s => s[0]), x.off], [pago, 1, 3, [['Press de banca', 40, 47.5]], [['Peso', 'kg', 66, 64], ['Grasa', '%', 30, 29]], 3, [1, 1, 1, 2], false]); if (/77\.7/.test(JSON.stringify(x))) mal.push('El correo lleva medidas privadas');
    const { a, ...z } = m, limpio = JSON.parse(JSON.stringify(ctx.mesLimpio(m))); for (const k in z) igual('Limpiar no cambia ' + k, limpio[k], z[k]); }
  // El PDF desde la app
  await K.evaluate(t => { irA('progreso'); verReporte(false, t); }, pago); const [baja] = await Promise.all([K.waitForEvent('download'), K.getByRole('button', { name: 'Descargar en PDF' }).click()]); await baja.saveAs(OUT + '/reporte-app.pdf'); igual('PDF de la app', readFileSync(OUT + '/reporte-app.pdf').subarray(0, 5).toString(), '%PDF-');
  // El mes en curso también viaja con su evaluación, por si no vuelve a abrir la app
  await K.evaluate(() => S.db.doc(BASE() + '/historial/hoy').set({ fecha: Date.now(), titulo: 'Prueba', min: 30, volumen: 100, series: 1, prs: [], detalle: [{ nombre: 'Press de banca', sets: [{ kg: 50, reps: 8 }] }] })); const y = await espera('mes en curso', () => av.find(x => x.tipo === 'mes' && x.meses.length === 2)); if (y) igual('En curso', y.meses[1].ev.length, 3);
  // Se apaga y queda guardado en su cuenta
  await K.evaluate(() => abrirCuenta()); await K.getByRole('switch', { name: 'Reporte del mes por correo' }).click(); await ver(K, 'Apagado'); await espera('apagado', () => av.find(x => x.tipo === 'mes' && x.off)); igual('Guardado', await K.evaluate(async () => (await S.db.doc(PRIV() + '/ajustes/correo').get()).data()), { reporte: false }); await K.waitForTimeout(400); await K.screenshot({ path: OUT + '/reporte-cuenta.png' });
  // Génesis ve el mismo reporte
  await C.evaluate(l => abrirCliente(l), L); await C.getByRole('button', { name: 'Ver su reporte del mes' }).click(); await C.getByRole('button', { name: 'Mes anterior' }).click(); await ver(C, 'Entrenó 4 de las 4 semanas'); await C.waitForTimeout(800); await foto(C, 'genesis');
  await C.evaluate(l => { S.vista = 'cliente'; render(); const x = document.createElement('button'); x.dataset.ok = 1; return eliminarCliente(l, x); }, L); await espera('borrar', () => av.find(x => x.tipo === 'mes' && x.cid === L));
  const M = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); await M.route('**/icon-192.png', r => r.fulfill({ path: new URL('../icons/icon-192.png', import.meta.url).pathname })); await M.setContent(correos.at(-1).htmlBody); await M.waitForTimeout(400); igual('Ancho del correo', await M.evaluate(() => document.documentElement.scrollWidth), 390); await foto(M, 'correo');
} catch (e) { mal.push('FALLÓ el recorrido: ' + e.message.split('\n').slice(0, 3).join(' | ')); let i = 0; for (const p of b.contexts().flatMap(c => c.pages())) await p.screenshot({ path: `${OUT}/reporte-fallo-${i++}.png` }).catch(() => {}); }
console.log(mal.length ? 'PROBLEMAS (reportes):\n' + mal.join('\n') : 'Reportes OK');
await b.close(); process.exit(mal.length ? 1 : 0);
