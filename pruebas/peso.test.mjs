// Un peso por serie: se arma en la rutina, sale así al entrenar y la progresión no lo aplana. Se corre con:  bash pruebas/correr.sh peso.test.mjs
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const NM = new URL('./node_modules/firebase/', import.meta.url).pathname;
const OUT = new URL('./capturas', import.meta.url).pathname; mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
const mal = [];
const igual = (que, dio, esperado) => { if (JSON.stringify(dio) !== JSON.stringify(esperado)) mal.push(`${que}: esperaba ${JSON.stringify(esperado)} y dio ${JSON.stringify(dio)}`); };
async function nueva(nombre) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'es-CR', timezoneId: 'America/Costa_Rica', serviceWorkers: 'block' });
  await ctx.route(u => !/^http:\/\/(127\.0\.0\.1|localhost):/.test(u.href), async r => {
    const u = r.request().url();
    if (u.startsWith('https://www.gstatic.com/firebasejs/')) return r.fulfill({ path: NM + u.split('/').pop(), contentType: 'text/javascript' });
    if (globalThis.externo) return globalThis.externo(r, u);
    return r.abort();
  });
  const p = await ctx.newPage(); p.setDefaultTimeout(10000);
  p.on('pageerror', e => mal.push(`[${nombre}] error JS: ${e.message}`));
  await p.goto('http://localhost:8766/'); return p;
}
const ver = (p, t) => p.getByText(t).first().waitFor();
const cuerpo = p => p.innerText('body');
const foto = (p, n) => p.screenshot({ path: `${OUT}/peso-${n}.png` });
async function cuenta(p, nombre, mail) {
  await p.getByText('Soy nuevo: crear cuenta').click(); await p.fill('#anom', nombre); await p.fill('#amail', mail);
  await p.getByRole('radio', { name: 'Mujer' }).click(); await p.fill('#aclave', 'Pesas-2026!'); await p.click('#abtn');
}
if (process.env.FOTOS) await import(process.env.FOTOS);
const boton = (p, name, exact = true) => p.getByRole('button', { name, exact });
try {
  const C = await nueva('coach'); await cuenta(C, 'Génesis', 'coach@genefit.test'); await C.getByText('Soy el coach').click(); await ver(C, 'Mis clientes');
  await C.evaluate(() => cargarEjemplos());
  const K = await nueva('laura'); await cuenta(K, 'Laura', 'laura@genefit.test'); await K.locator('#f-edad').waitFor();
  await C.waitForFunction(() => { window.L = S.clientes.find(x => x.alias === 'Laura')?.id; return !!L; });
  await C.evaluate(() => S.db.doc('acceso/' + L).set({ sesAprob: { p: { c: 8, t: Date.now(), f: Date.now(), v: Date.now() + 20 * 864e5 } } }));
  await K.evaluate(() => { ls.set('gf-saludo-' + S.me, true); return S.db.doc(BASE()).update({ ficha: { edad: 30, fecha: Date.now(), tiempo: '1 a 3 años', nivel: 'Intermedio', exp: ['Ninguna'], pat: ['Ninguna'], les: ['Ninguna'] } }); });
  await C.evaluate(() => S.db.doc('acceso/' + L).set({ pagoHasta: Date.now() + 20 * 864e5, plan: 'rut' }, { merge: true })); await K.waitForFunction(() => planVigente(S.acceso));
  // Génesis arma la rutina tocando la pantalla
  await C.evaluate(() => { nuevaRutina('plantilla'); S.draft.nombre = 'Pecho'; S.draft.ejercicios.push({ nombre: 'Pec deck', series: 4, reps: 12, kg: 12, desc: 90 }, { nombre: 'Press de banca', series: 3, reps: 8, kg: 40, desc: 90 }); render(); });
  await boton(C, 'Un peso por serie').first().click(); igual('Arranca con lo que ya tenía', await C.evaluate(() => S.draft.ejercicios[0].det), Array(4).fill({ kg: 12, reps: 12 }));
  for (const [j, k] of [[1, 10], [2, 8], [3, 8]]) await C.getByLabel(`Kilos de la serie ${j + 1}`, { exact: true }).fill(String(k));
  await boton(C, '+ Agregar serie').click(); await boton(C, 'Quitar la serie 5').click();
  await boton(C, 'Mismo peso').first().click(); await boton(C, 'Un peso por serie').first().click(); // ir y volver no pierde lo escrito
  await foto(C, '1-editor'); await boton(C, 'Guardar rutina').click(); await C.waitForFunction(() => S.plantillas.some(p => p.nombre === 'Pecho'));
  igual('Rutina guardada', await C.evaluate(() => S.plantillas.find(p => p.nombre === 'Pecho').ejercicios), [{ nombre: 'Pec deck', series: 4, reps: 12, kg: 12, desc: 90, det: [12, 10, 8, 8].map(kg => ({ kg, reps: 12 })) }, { nombre: 'Press de banca', series: 3, reps: 8, kg: 40, desc: 90 }]);
  await C.evaluate(async () => { const { id, orden, ...x } = S.plantillas.find(p => p.nombre === 'Pecho'); await S.db.doc(`clientes/${L}/asignadas/a0`).set({ ...x, dias: [], fecha: Date.now() }); });
  await K.waitForFunction(() => S.asig.length === 1); await K.evaluate(() => irA('hoy')); await ver(K, '12 · 10 · 8 · 8 kg'); await foto(K, '2-hoy');
  // Entrenar y guardar
  const kilos = () => K.evaluate(() => S.ses.ejercicios.map(e => e.sets.map(x => x.kg)));
  const guardar = async n => { await K.evaluate(() => { S.ses.descFin = 0; abrirTerminar(); }); await K.click('#btnGuardar'); await K.waitForFunction(n => !S.ses && S.hist.length === n, n); await K.evaluate(() => cerrarHoja()); };
  await K.evaluate(() => iniciar('asig', 'a0')); igual('Primera vez', await kilos(), [[12, 10, 8, 8], [40, 40, 40]]); await foto(K, '3-entreno');
  await K.evaluate(() => { calcDiscos(0); usarPeso(0, 14); }); igual('Calculadora: solo la serie que sigue', (await kilos())[0], [14, 10, 8, 8]);
  await K.evaluate(() => { S.ses.ejercicios[0].sets[0].kg = 12; agregarCalentamiento(0); }); igual('El calentamiento no estorba', (await kilos())[0].slice(-4), [12, 10, 8, 8]);
  await K.evaluate(() => { S.ses.ejercicios.forEach(e => e.sets.forEach(x => x.ok = true)); }); await guardar(1);
  igual('Récord y volumen', await K.evaluate(() => [S.recs.find(r => r.nombre === 'Pec deck').kg, S.hist[0].volumen]), [12, 456 + 960]);
  await K.evaluate(() => iniciar('asig', 'a0')); igual('Sube cada serie', await kilos(), [[13, 11, 9, 9], [42.5, 42.5, 42.5]]); await foto(K, '4-segunda');
  // No completa la segunda y se salta la tercera: se repite, sin aplanar ni correr las series de lugar
  await K.evaluate(() => { const s = S.ses.ejercicios[0].sets; s[1].reps = 9; [0, 1, 3].forEach(j => s[j].ok = true); }); await guardar(2);
  await K.evaluate(() => iniciar('asig', 'a0')); igual('Repite cada serie', (await kilos())[0], [13, 11, 9, 9]);
  // Editar el entreno guardado conserva el lugar de cada serie
  await K.evaluate(() => { S.ses = null; guardarSes(); editarEntreno(S.hist[0].id); }); await guardar(2);
  igual('Editar no lo aplana', await K.evaluate(() => { const e = S.hist[0].detalle[0]; return [e.esc, e.sets.map(x => x.p)]; }), [[12, 10, 8, 8], [0, 1, 3]]);
  // Reglas sueltas, con historial puesto a mano
  const R = await K.evaluate(() => { const H = S.hist, A = S.acceso, det = L => ({ nombre: 'Pec deck', modo: 'kg', series: L.length, reps: 12, kg: Math.max(...L), det: L.map(kg => ({ kg, reps: 12 })) });
    const ent = (L, x = {}, y = {}) => ({ fecha: 1, detalle: [{ nombre: 'Pec deck', sets: L.map((kg, p) => ({ kg, reps: 12, p, ...y })), ...x }] }), kg = (e, hist) => { S.hist = hist; return seriesDet(e).L.map(x => x.kg); }, B = [12, 10, 8, 8];
    const o = { parejoViejo: kg(det(B), [ent([20, 20, 20, 20])]), cambioGenesis: kg(det([15, 12, 10, 10]), [ent(B, { esc: B })]), otraRutinaEnMedio: kg(det(B), [ent([30, 30, 30]), ent(B, { esc: B })]), rpe10: kg(det(B), [ent(B, { esc: B }, { rpe: 10 })]), piramide: kg(det([20, 25, 30]), [ent([20, 25, 30], { esc: [20, 25, 30] })]), sinPeso: kg(det([0, 0]), [ent([0, 0], { esc: [0, 0] })]), eligeCliente: kg(det([0, 0, 0]), [ent([15, 12, 10], { esc: [0, 0, 0] })]) };
    S.acceso = { ...A, progAuto: false }; o.sinProgresion = kg(det(B), [ent([14, 12, 10, 10], { esc: B })]); S.acceso = A;
    S.hist = [ent(B, { esc: B }), ent([20, 20, 20])]; o.parejoSigueLoSuyo = sugerencia('Pec deck', 12).kg; S.hist = [ent([60, 60, 55])]; o.parejoComoAntes = sugerencia('Pec deck', 12).kg; S.hist = [ent(B, { esc: B })]; o.parejoSinPrevio = sugerencia('Pec deck', 12);
    S.hist = H; return o; });
  igual('Reglas', R, { parejoViejo: [12, 10, 8, 8], cambioGenesis: [15, 12, 10, 10], otraRutinaEnMedio: [13, 11, 9, 9], rpe10: [12, 10, 8, 8], piramide: [22.5, 27.5, 32.5], sinPeso: [0, 0], eligeCliente: [16, 13, 11], sinProgresion: [12, 10, 8, 8], parejoSigueLoSuyo: 22.5, parejoComoAntes: 62.5, parejoSinPrevio: null });
  // Ajustar la rutina de un cliente, y volver a un solo peso
  await C.evaluate(() => { cerrarHoja(); S.vista = null; abrirCliente(L); }); await boton(C, 'Ajustar').click(); igual('Al editar sigue por serie', await C.evaluate(() => S.draft.ejercicios[0].det.map(x => x.kg)), [12, 10, 8, 8]);
  await boton(C, 'Mismo peso').first().click(); await boton(C, 'Guardar rutina').click(); await K.waitForFunction(() => !S.asig[0].ejercicios[0].det); igual('Vuelve a un peso', await K.evaluate(() => { const e = S.asig[0].ejercicios[0]; return [e.series, e.reps, e.kg]; }), [4, 12, 12]);
} catch (e) { mal.push('FALLÓ el recorrido: ' + e.message.split('\n').slice(0, 3).join(' | ')); let i = 0; for (const p of b.contexts().flatMap(c => c.pages())) await p.screenshot({ path: `${OUT}/peso-fallo-${i++}.png` }).catch(() => {}); }
console.log(mal.length ? 'PROBLEMAS (peso):\n' + mal.join('\n') : 'Peso por serie OK');
await b.close(); process.exit(mal.length ? 1 : 0);
