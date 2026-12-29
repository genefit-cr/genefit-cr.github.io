// Meta personal: el cliente la pone, la app mide el avance y Génesis la ve. Se corre con:  bash pruebas/correr.sh meta.test.mjs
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
const foto = (p, n) => p.screenshot({ path: `${OUT}/meta-${n}.png` });
async function cuenta(p, nombre, mail) {
  await p.getByText('Soy nuevo: crear cuenta').click(); await p.fill('#anom', nombre); await p.fill('#amail', mail);
  await p.getByRole('radio', { name: 'Mujer' }).click(); await p.fill('#aclave', 'Pesas-2026!'); await p.click('#abtn');
}
const err = async (p, t) => { await boton(p, 'Guardar meta').click(); const x = await p.innerText('#mt-err'); if (!t.test(x)) mal.push(`Debía avisar ${t} y dijo «${x}»`); };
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

  // Peso: avisos antes de guardar
  await K.getByText('Ponte una meta').click(); igual('Peso de la evaluación', await K.inputValue('#mt-de'), '64');
  await err(K, /al que quieres llegar/); await K.fill('#mt-v', '48'); await err(K, /por debajo de lo saludable/);
  await K.fill('#mt-v', '60'); await K.evaluate(() => { const i = document.querySelector('#mt-h'); i.value = isoDia(Date.now() + 10 * DIA); i.dispatchEvent(new Event('change')); }); await err(K, /más de 1 kg por semana/);
  await K.evaluate(() => { const i = document.querySelector('#mt-h'); i.value = isoDia(Date.now() + 90 * DIA); i.dispatchEvent(new Event('change')); });
  await foto(K, 'form'); await boton(K, 'Guardar meta').click(); await ver(K, 'Bajar a 60 kg'); await ver(K, 'Registra tu peso en Progreso');
  const mide = async (peso, dice, pc) => { await K.evaluate(p => S.db.collection(PRIV() + '/medidas').add({ fecha: Date.now(), peso: p }), peso); await ver(K, dice); igual('Avance con ' + peso, await K.evaluate(() => Math.floor(metaAvance(S.perfil.ficha.meta, S.hist, pesajes(S.med, S.evals)).p * 100)), pc); };
  await mide(63, 'Vas en 63 kg', 25); await mide(65, 'Vas en 65 kg', 0);
  // Actualizar la ficha no borra la meta
  await K.evaluate(() => editarFicha()); await K.fill('#f-edad', '35'); await K.click('#f-btn'); await K.waitForFunction(() => S.perfil.ficha.edad === 35 && !S.editFicha);
  igual('La meta sigue tras editar la ficha', await K.evaluate(() => S.perfil.ficha.meta?.valor), 60);
  // Génesis la ve, sin las medidas que no se comparten
  await C.evaluate(l => abrirCliente(l), L); await ver(C, 'Su meta'); await ver(C, 'Bajar a 60 kg'); await ver(C, 'No comparte sus medidas'); await foto(C, 'coach');
  igual('Génesis no puede cambiarla', await C.evaluate(l => S.db.doc('clientes/' + l).update({ 'ficha.meta.valor': 55 }).then(() => 'pasó', e => e.code), L), 'permission-denied');
  // Ajustar conserva lo avanzado, y llegar la cumple
  const t0 = await K.evaluate(() => { irA('hoy'); return S.perfil.ficha.meta.t; }); await boton(K, 'Cambiar').click(); await K.fill('#mt-v', '62'); await boton(K, 'Guardar meta').click(); await ver(K, 'Bajar a 62 kg');
  igual('Ajustar conserva el inicio', await K.evaluate(() => S.perfil.ficha.meta.t), t0);
  await mide(61.8, 'La cumpliste', 100); await foto(K, 'cumplida');

  // Fuerza: cuenta el máximo de los entrenos
  await boton(K, 'Poner otra meta').click(); await boton(K, 'Fuerza').click(); const ej = await K.inputValue('#mt-ej');
  await K.fill('#mt-v', '80'); await boton(K, 'Guardar meta').click(); await ver(K, 'Levantar 80 kg');
  const entreno = (dias, x) => K.evaluate(([d, x, ej]) => S.db.collection(BASE() + '/historial').add({ fecha: Date.now() - d * DIA, titulo: 'Prueba', min: 40, volumen: 400, series: 1, prs: [], detalle: [{ nombre: ej, sets: [{ kg: x, reps: 8 }] }] }), [dias, x, ej]);
  await entreno(0, 40); await ver(K, 'Vas en 40 kg'); await entreno(0, 30); await K.waitForFunction(() => S.hist.length === 2); await ver(K, 'Vas en 40 kg');
  await boton(K, 'Cambiar').click(); await K.fill('#mt-v', '35'); await err(K, /Ya levantas 40 kg/);

  // Constancia: cuenta semanas con los entrenos completos
  await boton(K, 'Constancia').click(); await boton(K, '2').click(); await boton(K, '12').click(); await boton(K, 'Guardar meta').click(); await ver(K, 'Entrenar 2 veces por semana'); await ver(K, 'Esta semana ya está cumplida'); await ver(K, '1 de 12');
  await K.evaluate(() => irA('progreso')); await ver(K, 'Entrenar 2 veces por semana');
  // Quitarla
  await boton(K, 'Cambiar').click(); await boton(K, 'Quitar mi meta').click(); await boton(K, 'Toca otra vez para quitarla').click(); await ver(K, 'Ponte una meta');
  igual('Se quitó', await K.evaluate(() => 'meta' in S.perfil.ficha), false);
  // Menores de edad: sin meta de peso
  await K.evaluate(() => { S.perfil.ficha.edad = 15; abrirMeta(true); }); igual('Menores sin peso', await boton(K, 'Peso corporal').count(), 0);
} catch (e) {
  for (const pg of b.contexts().flatMap(c => c.pages())) await pg.screenshot({ path: OUT + '/fallo-' + Math.random().toString(36).slice(2, 6) + '.png' }).catch(() => {});
  mal.push('FALLÓ: ' + e.message.split('\n').slice(0, 4).join(' | '));
}
console.log(mal.length ? 'PROBLEMAS:\n' + mal.join('\n') : 'Meta OK');
await b.close(); process.exit(mal.length ? 1 : 0);
