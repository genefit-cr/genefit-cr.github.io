// Una clienta con datos mal formados o con código escondido no debe poder ejecutar nada ni tumbar el panel de la coach.
// Se cambia un dato a la vez, directo en la base (como lo haría alguien que no usa la app), y se abren todas las pantallas.
// Corre con: bash pruebas/correr.sh datos-raros.test.mjs     (VERBOSO=1 dice cuáles frenan las reglas)
import { chromium } from 'playwright';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
const NM = new URL('./node_modules/firebase/', import.meta.url).pathname;
const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
async function nueva() {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-CR', timezoneId: 'America/Costa_Rica', serviceWorkers: 'block' });
  await ctx.route(u => !/^http:\/\/(127\.0\.0\.1|localhost):/.test(u.href), async r => {
    const u = r.request().url();
    return u.startsWith('https://www.gstatic.com/firebasejs/') ? r.fulfill({ path: NM + u.split('/').pop(), contentType: 'text/javascript' }) : r.abort();
  });
  const p = await ctx.newPage(); p.setDefaultTimeout(15000); await p.goto('http://localhost:8766/'); return p;
}
const cuenta = async (p, nombre, mail) => {
  await p.getByText('Soy nuevo: crear cuenta').click(); await p.fill('#anom', nombre); await p.fill('#amail', mail);
  await p.getByRole('radio', { name: 'Mujer' }).click(); await p.fill('#aclave', 'Pesas-2026!'); await p.click('#abtn');
};
const C = await nueva(); await cuenta(C, 'Génesis', 'coach@genefit.test'); await C.getByText('Soy el coach').click(); await C.getByText('Mis clientes').first().waitFor();
await C.evaluate(() => cargarEjemplos());
const K = await nueva(); await cuenta(K, 'Laura', 'laura@genefit.test'); await K.waitForFunction(() => S.perfil);
const L = await K.evaluate(() => S.me), t = Date.now();
await C.waitForFunction(L => S.clientes.some(c => c.id === L), L);
const foto = 'data:image/jpeg;base64,AAAA';
const BUENO = {
  '': { alias: 'Laura', alta: t, compartir: true, v: 2, sexo: 'f', ultimo: t, ultTitulo: 'Pierna', ultMin: 50, ultPRs: 1, ultVol: 900, compPend: { id: 'c1', fecha: t, monto: 24000 },
    tend: { ses30: 3, prs30: 1, estanc: ['Press de banca'], sube: ['Remo con barra'], sem: { ini: 1, n: 1 } }, dolor: { z: { hombros: 2 }, nota: 'ay', fecha: t },
    ses: { compradas: 0, log: [{ id: 'l1', t, r: 'Pierna', n: 'nota' }], paq: [{ id: 'p1', t, c: 2, m: 'sinpe', ref: '123', comp: 'c1' }, { id: 'p0', t: t - 9, c: 0, m: 'sinpe', pl: 'rut' }] },
    ficha: { edad: 30, tiempo: '1 a 3 años', nivel: 'Intermedio', exp: ['Deportes'], pat: ['Otra'], patNota: 'x', les: ['Hombro', 'Otra'], lesNota: 'y', fecha: t, acepto: t, meta: { tipo: 'fuerza', t: t - 1e9, valor: 100, de: 50, ej: 'Press de banca', hasta: t + 9e9 }, metas: [{ tipo: 'peso', valor: 60, fecha: t }] } },
  'historial/h1': { titulo: 'Pierna', rutina: 'Pierna', fecha: t, ini: t - 9e5, min: 50, series: 2, reps: 20, volumen: 900, nota: 'n', prs: ['Press de banca'], ejercicios: [{ nombre: 'Press de banca', series: 1, mejor: '60 kg × 8' }], detalle: [{ nombre: 'Press de banca', sets: [{ kg: 60, reps: 8, rpe: 8, t: 'n' }, { kg: 60, reps: 8, t: 'w' }] }, { nombre: 'Plancha', sets: [{ seg: 60 }] }, { nombre: 'Correr', sets: [{ km: 1, seg: 600 }] }] },
  'records/r1': { nombre: 'Press de banca', kg: 60, reps: 8, fecha: t },
  'medidas/m1': { fecha: t, peso: 60, grasa: 25, cintura: 70 }, 'medidas/m2': { fecha: t - 9e8, peso: 62, grasa: 26, cintura: 71 },
  'fotos/f1': { img: foto, pose: 'Frente', fecha: t },
  'comprobantes/c1': { img: foto, ref: '123', monto: 24000, fecha: t, estado: 'pendiente', cant: 2 },
  'mensajes/m1': { de: L, texto: 'hola', fecha: t },
};
// Las reglas de verdad, con la sesión de la clienta: dicen qué dato malo logra entrar a la base.
const env = await initializeTestEnvironment({ projectId: 'genefit-raros', firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 } });
const db = env.authenticatedContext(L).firestore();
await env.withSecurityRulesDisabled(c => c.firestore().doc('config/coach').set({ uid: 'coach', nombre: 'Gene' }));
const poner = (r, d) => { const x = db.doc('clientes/' + L + (r ? '/' + r : '')); return (r ? x.set(d) : x.set(d, { merge: true })).then(() => 1, e => e.code || String(e)); };
for (const [r, d] of Object.entries(BUENO)) { const x = await poner(r, d); if (x !== 1) { console.log('FALLA: las reglas no dejan guardar un dato bueno', r, x); process.exitCode = 1; } }
// Cada rama y cada hoja de los datos buenos, cambiada por algo malo.
const caminos = (o, p = []) => o && typeof o === 'object' ? Object.entries(o).flatMap(([k, v]) => [[...p, k], ...caminos(v, [...p, k])]) : [];
const cambia = (o, p, v) => { const n = structuredClone(o); let x = n; for (const k of p.slice(0, -1)) x = x[k]; x[p.at(-1)] = v; return n; };
const malo = q => `"><img src=x onerror="window.PWN='${q}'"><i data-q="`;
const casos = [];
for (const [r, d] of Object.entries(BUENO)) for (const p of caminos(d)) {
  casos.push([r, p, malo(r + ':' + p.join('.')), 'código']); casos.push([r, p, { a: 1 }, 'forma']); casos.push([r, p, null, 'vacío']);
}
casos.push(['', ['dolor', 'z'], { [malo('zona')]: 2 }, 'código'], ['', ['dolor', 'z'], { constructor: 'x' }, 'forma'], ['', ['ses', 'paq', 0, 'id'], 'constructor', 'pago']);
casos.push([`historial/${malo("id'").replaceAll('/', '')}`, ['titulo'], 'x', 'código'], ['historial/h1', ['fecha'], `0);window.PWN='fecha'//`, 'código']);
const fallas = [], frenados = [], entran = [];
// Un documento por caso, para probar las reglas en paralelo sin que un caso estorbe a otro.
await Promise.all(casos.map(async ([r, p, v, tipo], n) => {
  const u = 'u' + n, d = cambia(BUENO[r] || BUENO['historial/h1'], p, v), D = env.authenticatedContext(u).firestore(), que = `${r || 'ficha'} ${p.join('.')} (${tipo})`;
  if (r.startsWith('mensajes') && d.de === L) d.de = u;
  const x = await D.doc('clientes/' + u + (r ? '/' + r : '')).set(d).then(() => 1, () => 0);
  (x ? entran : frenados).push(x ? [r, p, v, que, d] : que);
}));
const resultados = await C.evaluate(async ([L, BUENO, entran]) => {
  ['comun', 'modo', 'det', 'chat'].forEach(cortar); const salida = [], falso = (id, d, col) => ({ id, ref: { parent: { id: col } }, data: () => d });
  // Los datos entran por docs(), igual que cuando llegan de la base.
  const armar = (r, d) => { const X = r ? { ...BUENO, [r]: d } : { ...BUENO, '': d }, de = c => docs({ docs: Object.entries(X).filter(([k]) => k.startsWith(c + '/')).map(([k, v]) => falso(k.slice(c.length + 1), v, c)) });
    S.clientes = docs({ docs: [falso(L, X[''], 'clientes')] }); S.det = { id: L, hist: de('historial'), recs: de('records'), asig: [], med: de('medidas'), fotos: de('fotos'), evals: [] }; S.msj = de('mensajes'); };
  const abrirDe = S.db.doc.bind(S.db);
  for (const [r, p, v, que, d] of [['', [], 0, 'datos buenos', BUENO['']], ...entran]) {
    const mal = new Set(), mirar = n => { if (document.querySelector('[onerror*=PWN],[data-q]')) mal.add('CÓDIGO en ' + n);
      document.querySelectorAll('[onclick]').forEach(e => { if (/window\.PWN='fecha'/.test(e.getAttribute('onclick'))) mal.add('CÓDIGO en botón de ' + n); }); };
    const prueba = (n, fn) => { try { fn(); } catch (e) { mal.add('se cae ' + n + ': ' + e.message); } mirar(n); };
    prueba('leer', () => armar(r, d)); S.conf = null;
    for (const t of ['clientes', 'pagos', 'mensajes']) prueba(t, () => { S.vista = null; S.tab = t; render(); });
    S.vista = 'cliente'; for (const t of ['resumen', 'progreso', 'cuerpo']) prueba('cliente ' + t, () => { S.detTab = t; render(); });
    prueba('chat', () => { S.chat = { cid: L, msgs: S.msj }; S.vista = 'chat'; render(); S.chat = null; S.vista = 'cliente'; S.detTab = 'resumen'; });
    prueba('marcar', () => abrirMarcar(L)); prueba('ajuste', () => abrirAjuste(L)); prueba('asignar', () => elegirPlantilla(L)); prueba('medallas', () => verMedallas(true));
    prueba('avisos', () => { $('#sheet').innerHTML = avisosAsignar(S.plantillas[0], S.clientes); }); prueba('entrenos', () => { S.ultVistos = new Map(); revisarEntrenos(); });
    prueba('pagos registrados', () => { if (v === 'constructor' && listaPagos().some(q => q.id.endsWith('constructor'))) mal.add('GANANCIA FALSA'); });
    if (r.startsWith('comprobantes')) { S.db.doc = () => ({ get: async () => falso('c1', d) }); try { await verComprobante(L, 'c1'); } catch (e) { mal.add('se cae comprobante: ' + e.message); } S.db.doc = abrirDe; mirar('comprobante'); }
    cerrarHoja(); if (mal.size) salida.push(que + ': ' + [...mal].slice(0, 4).join(' | '));
  } return salida;
}, [L, BUENO, entran]);
fallas.push(...resultados);
// Eliminar borra todo lo de la clienta, y al salir no quedan nombres ni montos en el teléfono de la coach.
await K.evaluate(async foto => { await S.db.doc(BASE() + '/comprobantes/c1').set({ img: foto, ref: '1', monto: 1, fecha: 1, estado: 'pendiente', cant: 1 }); await S.db.doc(BASE() + '/historial/h1').set({ titulo: 'x', fecha: 1 }); }, foto);
await C.reload(); await C.waitForFunction(L => S.clientes.some(c => c.id === L), L);
const quedan = await C.evaluate(async L => { await S.db.doc('clientes/' + L + '/evaluaciones/e1').set({ fecha: 1, peso: 60 }); const b = document.createElement('button'); b.dataset.ok = 1; await eliminarCliente(L, b);
  const n = []; for (const c of ['historial', 'evaluaciones', 'comprobantes']) { const q = await S.db.collection('clientes/' + L + '/' + c).get({ source: 'server' }); if (q.size) n.push(c); } if ((await S.db.doc('clientes/' + L).get({ source: 'server' })).exists) n.push('ficha'); return n; }, L);
if (quedan.length) fallas.push('al eliminar quedan: ' + quedan.join(', '));
await C.evaluate(() => { ls.set('gf-pagos-' + S.me, { a: 'Laura 24000' }); return salir(); }).catch(() => {}); await C.getByText('Soy nuevo: crear cuenta').waitFor();
if (await C.evaluate(() => Object.keys(localStorage).some(k => k.startsWith('gf-pagos-')))) fallas.push('al salir quedan los pagos en el teléfono');
await b.close(); await env.cleanup();
if (process.env.VERBOSO) console.log('Frenados por las reglas:', frenados.join('; '));
console.log(fallas.length ? fallas.map(f => 'FALLA: ' + f).join('\n') : 'Todo bien');
console.log(`${casos.length} casos, ${frenados.length} frenados por las reglas, ${entran.length} vistos en el panel, ${fallas.length} fallas`);
process.exit(fallas.length ? 1 : process.exitCode || 0);
