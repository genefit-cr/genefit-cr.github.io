// Recorrido de un cliente exigente: ficha al crear la cuenta, precios, compra que se cancela, lesión en la ficha,
// entreno sin señal, récord por error, búsqueda y plan vencido. Se corre con:  bash pruebas/correr.sh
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
const foto = (p, n) => p.screenshot({ path: `${OUT}/cliente-${n}.png` });
async function cuenta(p, nombre, mail) {
  await p.getByText('Soy nuevo: crear cuenta').click(); await p.fill('#anom', nombre); await p.fill('#amail', mail);
  await p.getByRole('radio', { name: 'Mujer' }).click(); await p.fill('#aclave', 'Pesas-2026!'); await p.click('#abtn');
}
if (process.env.FOTOS) await import(process.env.FOTOS);
try {
  const C = await nueva('coach'); await cuenta(C, 'Génesis', 'coach@genefit.test'); await C.getByText('Soy el coach').click(); await ver(C, 'Mis clientes');
  await C.evaluate(() => cargarEjemplos());
  const K = await nueva('laura');
  igual('Enlace a precios en la entrada', await K.getByRole('link', { name: 'Ver planes y precios' }).getAttribute('href'), 'precios/');
  await cuenta(K, 'Laura', 'laura@genefit.test');
  // La ficha sale apenas se crea la cuenta, sin pagar, y guarda un borrador
  await K.locator('#f-edad').waitFor(); igual('Planes antes de la ficha', await K.getByRole('button', { name: 'Elegir Rutina', exact: true }).count(), 0); await foto(K, '0-ficha');
  await K.fill('#f-edad', '34'); await K.locator('[data-v="Principiante"]').click(); await K.locator('[data-f="les"][data-v="Rodilla"]').click();
  await K.reload(); await K.locator('#f-edad').waitFor();
  igual('Borrador de la ficha', await K.evaluate(() => [S.fichaD.edad, S.fichaD.nivel, S.fichaD.les]), ['34', 'Principiante', ['Rodilla']]);
  await K.locator('[data-v="Nunca he entrenado"]').click(); await K.locator('[data-f="exp"][data-v="Ninguna"]').click(); await K.locator('[data-f="pat"][data-v="Presión alta"]').click(); await K.check('#f-acepto'); await K.click('#f-btn');
  // Después los precios, y sin haber pagado puede corregir su ficha
  await ver(K, 'Génesis ya puede ver tu ficha'); await K.waitForTimeout(500);
  await C.waitForFunction(() => S.clientes.find(x => x.alias === 'Laura')?.ficha?.edad === 34);
  await K.evaluate(() => abrirCuenta()); await K.getByRole('button', { name: 'Actualizar mi ficha' }).click(); await K.fill('#f-edad', '35'); await K.click('#f-btn');
  await C.waitForFunction(() => S.clientes.find(x => x.alias === 'Laura')?.ficha?.edad === 35);
  await ver(K, 'Elegir Rutina'); igual('Orden de los planes', (await K.locator('#view section .btn').allInnerTexts()).slice(0, 3), ['Comprar sesiones', 'Elegir Evaluación más rutina', 'Elegir Rutina']); igual('Ficha ya llena', await K.locator('#f-edad').count(), 0); await K.waitForTimeout(900); await foto(K, '1-precios');
  // Sin pagar recorre toda la app, pero no entrena
  igual('Pestañas sin pagar', await K.locator('#nav button').allInnerTexts(), ['Hoy', 'Ejercicios', 'Progreso', 'Coach']);
  await K.locator('#nav button', { hasText: 'Ejercicios' }).click(); await K.locator('#libres .pick').first().click(); await K.locator('#ficha .ficha-body').waitFor(); await foto(K, '1b-ejercicio-sin-pagar'); await K.evaluate(() => cerrarFicha()); await foto(K, '1c-ejercicios-sin-pagar');
  await K.locator('#nav button', { hasText: 'Progreso' }).click(); await ver(K, 'Tu progreso'); await K.waitForTimeout(900); await foto(K, '1d-progreso-sin-pagar'); await K.locator('#view').getByRole('tab', { name: 'Cuerpo' }).click(); await ver(K, 'Mi ficha');
  await K.locator('#nav button', { hasText: 'Coach' }).click(); await ver(K, 'Mensajes'); await K.waitForTimeout(900); await foto(K, '1e-coach-sin-pagar');
  for (const t of ['hoy', 'ejercicios', 'progreso', 'coach']) { await K.evaluate(t => irA(t), t); igual('Botones de entrenar sin pagar en ' + t, await K.locator('#view').getByRole('button', { name: /^(Empezar|Entrenamiento libre|\+ Crear)/ }).count(), 0); }
  await K.evaluate(() => iniciar('libre')); igual('Entrena sin pagar', await K.evaluate(() => !!S.ses), false); await K.evaluate(() => irA('hoy'));
  await K.getByRole('button', { name: 'Elegir Rutina', exact: true }).click(); await ver(K, 'Comprar plan'); await K.click('#cp-ok');
  // Cancelar la compra y comprar otra vez
  await K.getByRole('button', { name: 'Cancelar esta compra' }).click(); await foto(K, '2-cancelar');
  await K.getByRole('button', { name: 'Toca otra vez para cancelarla' }).click(); await ver(K, 'Compra cancelada');
  await C.waitForFunction(() => { const c = S.clientes.find(x => x.alias === 'Laura'); return c && !sesCli(c).pend && c.ultMsg?.texto.startsWith('Cancelé mi compra'); });
  igual('Borrador borrado', await K.evaluate(() => sessionStorage.getItem('gf-ficha')), null);
  await K.getByRole('button', { name: 'Elegir Rutina', exact: true }).click(); await K.click('#cp-ok'); await ver(K, 'Pago por confirmar');
  await C.evaluate(() => { window.L = S.clientes.find(x => x.alias === 'Laura').id; abrirCliente(L); });
  await C.getByRole('button', { name: 'Aceptar pago' }).click(); await ver(K, 'Vigente hasta el');
  if (/Compra tu paquete/.test(await cuerpo(K))) mal.push('Hoy ofrece sesiones a quien tiene plan');
  // Lesión: aviso a la coach al asignar y a la clienta al entrenar
  await C.evaluate(() => abrirAsignar(S.plantillas.find(x => x.nombre === 'Pierna completa').id, L));
  await ver(C, 'Lesiones: Rodilla'); await ver(C, 'Salud: Presión alta'); await foto(C, '3-coach-asignar');
  await C.getByText('Asignar a 1 cliente').click(); await ver(K, 'zonas que debes cuidar');
  await K.getByRole('button', { name: '¡Vamos!' }).click(); await foto(K, '4-hoy');
  await K.getByRole('button', { name: 'Empezar' }).first().click(); await ver(K, 'Puede cargar tu rodilla'); await foto(K, '5-lesion');
  await K.getByRole('button', { name: 'Alternativas' }).first().click();
  const alt = await K.locator('#sheet .pick b').allInnerTexts(); if (!alt.length) mal.push('Sin alternativas para la rodilla'); await foto(K, '6-alternativas');
  igual('Alternativas que cargan la rodilla', await K.evaluate(a => a.filter(n => cargaLesion(n).length), alt), []);
  await K.evaluate(() => cerrarHoja());
  // Sin señal: se guarda, avisa y llega completo al volver
  await K.locator('.check').first().click(); await K.context().setOffline(true);
  await K.getByRole('button', { name: 'Terminar' }).click(); await K.click('#btnGuardar');
  await K.locator('#sheet').getByText('Sin señal').waitFor({ timeout: 6000 }); await K.waitForTimeout(400); await foto(K, '7-sin-senal');
  igual('Entreno cerrado sin señal', await K.evaluate(() => [!!S.ses, S.hist.length]), [false, 1]);
  await K.context().setOffline(false); await K.evaluate(() => cerrarHoja());
  await C.waitForFunction(() => S.clientes.find(c => c.id === L).ultimo, null, { timeout: 45000 });
  // Se lee directo del servidor: entreno, récord y ficha llegan juntos o no llega ninguno
  igual('Llegó completo al volver la señal', await C.evaluate(async () => { const n = async c => (await S.db.collection(`clientes/${L}/${c}`).get({ source: 'server' })).size; return [await n('historial'), await n('records')]; }), [1, 1]);
  // Peso por error: avisa, y el récord se corrige al editar y al borrar
  const rec = () => K.evaluate(() => S.recs.find(r => r.nombre === 'Extensión de pierna')?.kg ?? null);
  igual('Récord inicial', await rec(), 40);
  const entrena = async kg => { await K.evaluate(kg => { S.acceso = { ...S.acceso, extra: Date.now() }; iniciar('asig', S.asig[0].id); setSet(0, 0, 'kg', kg); marcar(0, 0); S.ses.descFin = 0; abrirTerminar(); }, kg); };
  await entrena(4000); igual('Peso imposible', await K.evaluate(() => S.ses.ejercicios[0].sets[0].kg < 1000), true);
  await K.evaluate(() => { S.ses = null; guardarSes(); cerrarHoja(); });
  await entrena(400); await ver(K, '¿Es correcto?'); await foto(K, '8-peso-raro'); await K.click('#btnGuardar');
  await K.locator('#resImg').waitFor(); await K.waitForFunction(() => S.hist.length === 2 && S.recs[0]?.kg === 400); await K.evaluate(() => cerrarHoja());
  await K.evaluate(() => { editarEntreno(S.hist[0].id); setSet(0, 0, 'kg', 45); abrirTerminar(); }); await K.click('#btnGuardar'); await ver(K, 'Cambios guardados');
  await K.waitForFunction(() => S.recs[0]?.kg === 45);
  igual('El entreno editado conserva su récord', await K.evaluate(() => S.hist[0].prs), ['Extensión de pierna']);
  const borrar = async () => { await K.evaluate(() => { S.progTab = 'historial'; irA('progreso'); }); await K.locator('details.hrow summary').first().click(); const d = K.locator('details.hrow[open]'); await d.getByRole('button', { name: 'Borrar' }).click(); await d.getByRole('button', { name: /otra vez/ }).click(); };
  await borrar(); await K.waitForFunction(() => S.hist.length === 1 && S.recs[0]?.kg === 40);
  // Búsqueda
  const B = await K.evaluate(() => Object.fromEntries(['lagartijas', 'abdomen', 'sentadila', 'glúteos', 'empuje de cadera', 'piernas', 'press de banca', 'zzzzz'].map(q => [q, buscarEj(q).size])));
  console.log('Búsqueda:', JSON.stringify(B)); igual('Búsqueda sin sentido', B.zzzzz, 0); for (const [q, n] of Object.entries(B)) if (q !== 'zzzzz' && !n) mal.push('Buscar «' + q + '» no da nada');
  await K.evaluate(() => irA('ejercicios')); await K.fill('#q', 'lagartijas'); await K.waitForTimeout(200); if (!/lexion/.test(await K.innerText('#libres'))) mal.push('La lista no muestra flexiones');
  // Por vencer y vencido
  const vence = t => C.evaluate(t => S.db.doc('acceso/' + L).set({ extra: Date.now(), pagoHasta: Date.now() + t }, { merge: true }), t);
  await K.evaluate(() => { document.activeElement?.blur(); irA('hoy'); }); await vence(2.5 * 864e5); await ver(K, 'Vence en 3 días'); await ver(K, 'Renovar plan'); await foto(K, '9-por-vencer');
  // «Empezar» queda a la vista en un teléfono corto aunque el plan esté por vencer
  const tam = K.viewportSize(); await K.setViewportSize({ width: 390, height: 664 }); await K.evaluate(() => scrollTo(0, 0));
  igual('Empezar tapado por el menú', await K.evaluate(() => { const b = [...document.querySelectorAll('#view button')].find(x => /^\s*Empezar/i.test(x.innerText)); return !b || b.getBoundingClientRect().bottom > document.querySelector('#nav').getBoundingClientRect().top; }), false);
  await K.setViewportSize(tam);
  // El peso sale de lo último que levantó, no del peso más alto de la rutina
  const pesos = await K.evaluate(() => { const H = S.hist, A = S.asig, hist = r => [{ fecha: Date.now(), detalle: [{ nombre: 'Curl femoral acostado', sets: [{ kg: 27.5, reps: r }] }] }];
    const con = (r, nombre) => { S.hist = hist(r); S.acceso = { ...S.acceso, extra: Date.now() }; S.asig = [{ id: 'x', nombre: 'X', ejercicios: [{ nombre, series: 1, reps: 12, kg: 35 }] }]; iniciar('asig', 'x'); const e = S.ses.ejercicios[0]; S.ses = null; return [e.sets[0].kg, e.sug?.txt || '']; };
    const res = [con(12, 'Curl femoral acostado'), con(9, 'Curl femoral acostado'), con(12, 'Remo con barra')]; S.hist = H; S.asig = A; guardarSes(); S.vista = null; render(); return res; });
  igual('Peso sugerido', pesos, [[30, 'Sube 2,5 kg: la vez pasada hiciste 12 reps. Tu rutina dice 35 kg'], [27.5, 'Mantén 27,5 kg y busca llegar a 12 reps. Tu rutina dice 35 kg'], [35, '']]);
  await K.evaluate(() => { S.acceso = { ...S.acceso, extra: Date.now() }; iniciar('asig', S.asig[0].id); }); await vence(-864e5); await K.waitForFunction(() => restringido() === 'vencido');
  await ver(K, 'Agregar serie'); await K.evaluate(() => minimizar()); await ver(K, 'Terminar mi entreno en curso');
  await K.evaluate(() => { S.ses = null; guardarSes(); render(); });
  igual('Pestañas con plan vencido', await K.locator('#nav button').allInnerTexts(), ['Hoy', 'Ejercicios', 'Progreso', 'Coach']); await foto(K, '10-vencido');
  await K.locator('#nav button', { hasText: 'Progreso' }).click(); await ver(K, 'Récords personales'); await foto(K, '11-vencido-progreso');
  await K.evaluate(() => { S.acceso = { ...S.acceso, extra: Date.now() }; iniciar('asig', S.asig[0].id); }); igual('Entrena sin plan', await K.evaluate(() => !!S.ses), false);
  await K.locator('#nav button', { hasText: 'Coach' }).click(); await ver(K, 'Mensajes'); if (await K.getByRole('button', { name: 'Empezar' }).count()) mal.push('Coach deja empezar con plan vencido');
} catch (e) { mal.push('FALLÓ el recorrido: ' + e.message.split('\n').slice(0, 3).join(' | ')); let i = 0; for (const p of b.contexts().flatMap(c => c.pages())) await p.screenshot({ path: `${OUT}/cliente-fallo-${i++}.png` }).catch(() => {}); }
console.log(mal.length ? 'PROBLEMAS (cliente):\n' + mal.join('\n') : 'Cliente OK');
await b.close(); process.exit(mal.length ? 1 : 0);
