// Medallas: salen de los entrenos y las metas. Se corre con:  bash pruebas/correr.sh medallas.test.mjs
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const NM = new URL('./node_modules/firebase/', import.meta.url).pathname;
const OUT = new URL('./capturas', import.meta.url).pathname; mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
const mal = [];
const igual = (que, dio, esperado) => { if (JSON.stringify(dio) !== JSON.stringify(esperado)) mal.push(`${que}: esperaba ${JSON.stringify(esperado)} y dio ${JSON.stringify(dio)}`); };
async function nueva(nombre) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'es-CR', timezoneId: 'America/Costa_Rica', serviceWorkers: 'block' });
  await ctx.route(u => !/^http:\/\/(127\.0\.0\.1|localhost):/.test(u.href), r => { const u = r.request().url();
    return u.startsWith('https://www.gstatic.com/firebasejs/') ? r.fulfill({ path: NM + u.split('/').pop(), contentType: 'text/javascript' }) : r.abort(); });
  const p = await ctx.newPage(); p.setDefaultTimeout(10000);
  p.on('pageerror', e => mal.push(`[${nombre}] error JS: ${e.message}`));
  await p.goto('http://localhost:8766/'); return p;
}
const ver = (p, t) => p.getByText(t).first().waitFor();
const boton = (p, name, exact = true) => p.getByRole('button', { name, exact });
const foto = (p, n) => p.screenshot({ path: `${OUT}/medallas-${n}.png` });
async function cuenta(p, nombre, mail) {
  await p.getByText('Soy nuevo: crear cuenta').click(); await p.fill('#anom', nombre); await p.fill('#amail', mail);
  await p.getByRole('radio', { name: 'Mujer' }).click(); await p.fill('#aclave', 'Pesas-2026!'); await p.click('#abtn');
}
try {
  const C = await nueva('coach'); await cuenta(C, 'Génesis', 'coach@genefit.test'); await C.getByText('Soy el coach').click(); await ver(C, 'Mis clientes');
  await C.evaluate(() => cargarEjemplos());
  const K = await nueva('laura'); await cuenta(K, 'Laura', 'laura@genefit.test');
  await K.waitForFunction(() => S.perfil); const L = await K.evaluate(() => S.me);
  await C.waitForFunction(l => S.clientes.some(c => c.id === l), L);
  await C.evaluate(async l => { await S.db.doc('acceso/' + l).set({ autorizado: true }, { merge: true }); const { id, orden, ...d } = S.plantillas[0]; await S.db.doc(`clientes/${l}/asignadas/a1`).set({ ...d, fecha: Date.now() });
    await S.db.doc(`clientes/${l}/evaluaciones/e1`).set({ fecha: Date.now() - 864e5, peso: 64, estatura: 165 }); }, L);
  await K.fill('#f-edad', '34'); for (const [f, v] of [['tiempo', '1 a 3 años'], ['nivel', 'Intermedio'], ['exp', 'Pesas o gimnasio'], ['pat', 'Ninguna'], ['les', 'Ninguna']]) await K.locator(`[data-f="${f}"][data-v="${v}"]`).click();
  await K.check('#f-acepto'); await K.click('#f-btn');
  await K.waitForFunction(() => S.perfil?.ficha && S.asig.length && S.evals.length);
  await K.evaluate(() => { ls.set('gf-saludo-' + S.me, true); irA('hoy'); });

  const DIA = 864e5, tiene = (p = K) => p.evaluate(() => (S.det ? susMedallas() : misMedallas()).filter(m => m.fecha).map(m => m.id).sort());
  const entreno = (id, dias, kg, volumen = 400) => K.evaluate(([id, d, x, v]) => S.db.doc(BASE() + '/historial/' + id).set({ fecha: lunes(Date.now()) + 6e7 - d * DIA, titulo: 'Prueba', min: 40, volumen: v, series: 1, prs: [], detalle: [{ nombre: 'Press de banca', sets: [{ kg: 200, reps: 1, t: 'w' }, { kg: x, reps: 8 }] }] }), [id, dias, kg, volumen]);
  const cuantos = n => K.waitForFunction(n => S.hist.length === n, n);

  // Sin entrenos no hay medallas ni tarjeta en Hoy
  igual('Sin entrenos', await tiene(), []); igual('Tarjeta sin entrenos', await K.locator('.medP').count(), 0);

  // El primer entreno, guardado desde la app, la entrega en el resumen
  await K.evaluate(() => { iniciar('asig', 'a1'); S.ses.ejercicios.forEach(e => e.sets.forEach(x => { x.kg = 5; x.reps = 5; x.ok = true; })); render(); abrirTerminar(); });
  await K.click('#btnGuardar'); await ver(K, '¡Ganaste una medalla!'); await K.locator('.medN').getByText('Primer entreno').waitFor(); await K.waitForTimeout(900); await foto(K, 'ganada');
  await boton(K, 'Listo').click(); igual('Tras el primer entreno', await tiene(), ['ent1']);
  await K.evaluate(() => S.db.doc(BASE() + '/historial/' + S.hist[0].id).delete()); await cuantos(0); igual('Al borrarlo se va', await tiene(), []);

  // Semanas seguidas y marcas: el calentamiento y el primer registro no son marca
  await entreno('w3', 21, 40); await entreno('w2', 14, 40); await entreno('w1', 7, 45); await cuantos(3);
  igual('Tres semanas', await tiene(), ['ent1', 'kg1000', 'mar1']); await entreno('w0', 0, 45); await cuantos(4); igual('Cuatro semanas', await tiene(), ['ent1', 'kg1000', 'mar1', 'rac4']);
  igual('La racha entrega el día en que se cumple', await K.evaluate(() => misMedallas().find(m => m.id === 'rac4').fecha === S.hist[0].fecha), true);
  // Con un hueco no hay racha, y corregir un entreno corrige la medalla
  await K.evaluate(() => S.db.doc(BASE() + '/historial/w2').delete()); await cuantos(3); igual('Con una semana en blanco', await tiene(), ['ent1', 'kg1000', 'mar1']);
  igual('Racha en curso', await K.evaluate(() => misMedallas().find(m => m.id === 'rac4').va), 2);
  await entreno('w2', 14, 40, 9000); await cuantos(4); igual('Diez mil kilos', (await tiene()).includes('kg10000'), true);

  // Meta cumplida: cuenta, y sigue contando al cambiarla, al editar la ficha y al quitarla
  await K.evaluate(() => S.db.doc(BASE()).update({ 'ficha.meta': { tipo: 'fuerza', ej: 'Press de banca', de: 40, valor: 45, t: lunes(Date.now()) - 20 * DIA } }));
  await K.waitForFunction(() => misMedallas().find(m => m.id === 'met1').fecha); await K.evaluate(() => abrirMeta(true));
  await boton(K, 'Constancia').click(); await boton(K, 'Guardar meta').click(); await ver(K, 'Entrenar 3 veces por semana'); igual('Se anotó', await K.evaluate(() => S.perfil.ficha.metas.map(m => m.valor)), [45]);
  await K.evaluate(() => editarFicha()); await K.fill('#f-edad', '35'); await K.click('#f-btn'); await K.waitForFunction(() => S.perfil.ficha.edad === 35 && !S.editFicha);
  await boton(K, 'Cambiar').click(); await boton(K, 'Quitar mi meta').click(); await boton(K, 'Toca otra vez para quitarla').click(); await ver(K, 'Ponte una meta');
  igual('Una meta sin cumplir no se anota', await K.evaluate(() => S.perfil.ficha.metas.length), 1); igual('Medalla de meta', (await tiene()).includes('met1'), true);

  // Pantallas
  await K.evaluate(() => irA('hoy')); await K.locator('.medP').click(); await ver(K, 'Tus medallas'); igual('Todas en pantalla', await K.locator('.medG button').count(), 24); await foto(K, 'todas');
  await boton(K, '4 semanas seguidas: ganada').click(); await ver(K, /La ganaste el/); await boton(K, 'Listo').click();
  await boton(K, '10 entrenos: sin ganar').click(); await K.locator('.medS').getByText('Te faltan 6 entrenos').waitFor(); await boton(K, 'Listo').click();
  await boton(K, 'Volver').click(); await K.evaluate(() => { S.progTab = 'resumen'; irA('progreso'); }); await ver(K, 'Tus medallas'); await boton(K, 'Ver todas').first().waitFor();
  // Génesis ve las mismas
  await C.evaluate(l => abrirCliente(l), L); await ver(C, 'Sus medallas'); igual('Génesis ve las mismas', await tiene(C), await tiene());
  await C.evaluate(() => verMedallas(true)); await C.locator('h1').getByText('Sus medallas').waitFor(); await foto(C, 'coach'); await boton(C, 'Volver').click(); await ver(C, 'Asignar rutina');

  // Con más entrenos de los que caben en pantalla, cuentan todos
  await K.evaluate(async () => { for (let k = 0; k < 2; k++) { const w = S.db.batch(); for (let i = 0; i < 103; i++) w.set(S.db.doc(BASE() + '/historial/v' + k + '-' + i), { fecha: Date.now() - (60 + k * 103 + i) * DIA, titulo: 'Viejo', min: 30, volumen: 100, series: 1, prs: [], detalle: [] }); await w.commit(); } });
  await K.waitForFunction(() => { irA('hoy'); return S.hist.length === 150 && misMedallas()?.find(m => m.id === 'ent200').va === 210; }); igual('Más de 150', (await tiene()).includes('ent200'), true);
  await C.waitForFunction(() => S.det.hist.length === 120 && susMedallas()?.find(m => m.id === 'ent200').fecha);
} catch (e) {
  for (const pg of b.contexts().flatMap(c => c.pages())) await pg.screenshot({ path: OUT + '/fallo-' + Math.random().toString(36).slice(2, 6) + '.png' }).catch(() => {});
  mal.push('FALLÓ: ' + e.message.split('\n').slice(0, 4).join(' | '));
}
console.log(mal.length ? 'PROBLEMAS:\n' + mal.join('\n') : 'Medallas OK');
await b.close(); process.exit(mal.length ? 1 : 0);
