// Paquetes de sesiones: el cliente entrena sin esperar a nadie, Génesis marca cada sesión, y el paquete vence al mes. Se corre con:  bash pruebas/correr.sh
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
const foto = (p, n) => p.screenshot({ path: `${OUT}/sesiones-${n}.png` });
async function cuenta(p, nombre, mail) {
  await p.getByText('Soy nuevo: crear cuenta').click(); await p.fill('#anom', nombre); await p.fill('#amail', mail);
  await p.getByRole('radio', { name: 'Mujer' }).click(); await p.fill('#aclave', 'Pesas-2026!'); await p.click('#abtn');
}
if (process.env.FOTOS) await import(process.env.FOTOS);
const boton = (p, name, exact = true) => p.getByRole('button', { name, exact });
try {
  const C = await nueva('coach'); await cuenta(C, 'Génesis', 'coach@genefit.test'); await C.getByText('Soy el coach').click(); await ver(C, 'Mis clientes');
  await C.evaluate(() => cargarEjemplos());
  const K = await nueva('laura'); await cuenta(K, 'Laura', 'laura@genefit.test');
  await K.fill('#f-edad', '34'); for (const [f, v] of [['tiempo', '1 a 3 años'], ['nivel', 'Intermedio'], ['exp', 'Pesas o gimnasio'], ['pat', 'Ninguna'], ['les', 'Ninguna']]) await K.locator(`[data-f="${f}"][data-v="${v}"]`).click();
  await K.check('#f-acepto'); await K.click('#f-btn');
  await boton(K, 'Comprar sesiones').click(); await boton(K, '1').click(); await ver(K, 'Las que no uses a tiempo se vencen'); await K.fill('#cp-c', '2'); await K.locator('#cp-c').blur(); await foto(K, '1-comprar');
  await boton(K, 'Comprar 2 sesiones').click(); await ver(K, 'Cancelar esta compra');
  // Al aceptar el pago corre 1 mes
  await C.waitForFunction(() => { const c = S.clientes.find(x => x.alias === 'Laura'); if (!c || !sesCli(c).pend) return false; window.L = c.id; return true; });
  await C.evaluate(() => { const [p] = S.plantillas; const { id, orden, ...d } = p; return S.db.doc(`clientes/${L}/asignadas/a1`).set({ ...d, fecha: Date.now() }); });
  await C.evaluate(() => abrirCliente(L)); await ver(C, '¿Qué cubre este pago?');
  await boton(C, 'Aceptar pago').click(); await ver(C, 'Elige qué días entrena por semana'); await C.getByRole('radio', { name: 'Una quincena' }).click(); await ver(C, await C.evaluate(() => fechaLarga(finQuincena(Date.now()))));
  for (const d of await C.evaluate(() => NOMDIA)) await boton(C, d).click(); await C.waitForTimeout(3000); await C.evaluate(() => [...document.querySelectorAll('#view button')].find(b => b.textContent === 'Aceptar pago').scrollIntoView({ block: 'end' })); await C.evaluate(() => scrollBy(0, 110)); await foto(C, '3-confirmar'); await boton(C, 'Aceptar pago').click(); await ver(C, 'Pago confirmado: 2 sesiones');
  igual('Quincena', await C.evaluate(async () => { const x = (await S.db.doc('acceso/' + L).get()).data(), v = Object.values(x.sesAprob)[0]; return [v.per, v.v, x.dias]; }), ['quin', await C.evaluate(() => finQuincena(Date.now())), [0, 1, 2, 3, 4, 5, 6]]);
  await K.waitForFunction(() => sesDe(S.perfil, S.acceso).rest === 2 && S.asig.length);
  igual('Vence en una quincena', await K.evaluate(() => sesDe(S.perfil, S.acceso).vence), await K.evaluate(() => ({ t: finQuincena(Date.now()), n: 2 })));
  igual('Mensaje de la compra', /Tienes hasta el .* para usarlas/.test(await K.evaluate(() => S.perfil.ultMsg.texto)), true);
  await K.evaluate(() => { ls.set('gf-saludo-' + S.me, true); irA('hoy'); }); await ver(K, 'Vencen el');
  // Quien tiene sesiones abre su rutina directo, y entrenar no descuenta nada por sí solo
  igual('Queda algo de la autorización', await K.getByText(/autoriza|Empezar sesión con/i).count(), 0); await foto(K, '2-hoy');
  for (const a of [['asig', 'a1'], ['libre']]) { await K.evaluate(a => iniciar(...a), a); igual('Abre directo: ' + a[0], await K.evaluate(() => !!S.ses), true); await K.evaluate(() => { S.ses = null; guardarSes(); S.vista = null; irA('hoy'); }); }
  igual('Entrenar no descuenta', await K.evaluate(() => sesDe(S.perfil, S.acceso).rest), 2);
  // El aviso de ingreso también sale para quien solo tiene sesiones
  const avisos = []; globalThis.externo = (r, u) => { if (u.startsWith('https://script.google.com/')) avisos.push(JSON.parse(r.request().postData()).tipo); return r.abort(); };
  await K.evaluate(async () => { await S.db.doc(BASE()).update({ alta: Date.now() - 864e5 }); ls.set('gf-avisos', []); ls.set('gf-ingreso-' + S.me, 0); }); await K.reload(); await K.waitForFunction(() => S.perfil && S.acceso); await K.waitForTimeout(1500);
  igual('Aviso de ingreso', [avisos.includes('ingreso'), await K.evaluate(() => planVigente(S.acceso) || !!S.acceso.autorizado)], [true, false]);
  // El cliente no puede tocar lo que anota Génesis; ella marca y se descuenta 1
  igual('Se anota solo', await K.evaluate(() => S.db.doc('acceso/' + S.me).set({ sesLog: [{ id: 'z', t: Date.now() }] }, { merge: true }).then(() => 'pasó', e => e.code)), 'permission-denied');
  await C.evaluate(() => irA('pagos')); await boton(C, 'Marcar sesión').click(); await boton(C, 'Descontar 1 sesión').click(); await ver(C, 'Sesión marcada. Le queda 1.');
  await K.waitForFunction(() => sesDe(S.perfil, S.acceso).rest === 1); await C.locator('#sheet').waitFor({ state: 'hidden' });
  // Marcar otra el mismo día pide confirmar; la última del paquete no cierra el acceso ese día
  await C.evaluate(() => irA('pagos')); await foto(C, '6-lista'); await boton(C, 'Marcar sesión').click(); await foto(C, '7-marcar'); await boton(C, 'Descontar 1 sesión').click(); await C.getByRole('button', { name: 'Ya tiene una sesión ese día' }).click(); await ver(C, 'Le quedan 0.');
  await K.waitForFunction(() => sesDe(S.perfil, S.acceso).rest === 0); igual('La última sesión cierra el acceso ese día', await K.evaluate(() => restringido()), null);
  // Marcada la última: entrena esa vez, y al guardar el entreno se cierra aunque sea el mismo día (antes seguía abierto hasta la medianoche)
  igual('Motivo en el panel', await C.evaluate(() => motivoAcceso(S.clientes.find(c => c.id === L))), 'le marcaste una sesión hoy y todavía no la entrena');
  await K.evaluate(() => { iniciar('asig', 'a1'); S.ses.ejercicios[0].sets[0].kg = 20; marcar(0, 0); S.ses.descFin = 0; abrirTerminar(); }); await K.click('#btnGuardar'); await K.waitForFunction(() => !S.ses && S.hist.length === 1);
  await K.waitForFunction(() => restringido() === 'vencido'); await K.evaluate(() => { cerrarHoja(); irA('hoy'); });
  // Génesis le asigna otra rutina: el panel avisa que no tiene nada pago; ella la ve, pero no la puede empezar
  await C.evaluate(() => { cerrarHoja(); abrirAsignar(S.plantillas[1].id, L); }); await ver(C, 'Laura no tiene nada pago'); await C.waitForTimeout(3000); await C.evaluate(() => [...document.querySelectorAll('#sheet .notice')].at(-1).scrollIntoView({ block: 'center' })); await foto(C, '12-asignar-sin-pago');
  await C.getByRole('button', { name: /^Asignar a 1 cliente/ }).click(); await K.waitForFunction(() => S.asig.length === 2);
  await ver(K, 'Tus rutinas'); await ver(K, 'Comprar para empezar'); await K.waitForTimeout(3000); await K.evaluate(() => scrollTo(0, 0)); await foto(K, '13-rutina-cerrada');
  igual('Botones de empezar', await K.getByRole('button', { name: 'Empezar', exact: true }).count(), 0);
  for (const a of [['asig', 'a1'], ['libre']]) { await K.evaluate(a => iniciar(...a), a); igual('Empieza sin pagar: ' + a[0], await K.evaluate(() => !!S.ses), false); }
  for (const [t, x] of [['progreso', 'Progreso'], ['coach', 'Mensajes']]) { await K.evaluate(t => irA(t), t); await ver(K, x); igual('Abierto sin pagar: ' + t, await K.evaluate(() => abiertoSinPagar()), true); }
  // Sesión de cortesía: abre la rutina, no cuenta como ingreso y se puede quitar
  await K.evaluate(() => irA('hoy')); await C.evaluate(() => abrirCliente(L)); await boton(C, 'Dar 1 sesión de cortesía').waitFor(); await C.waitForTimeout(3000); await C.evaluate(() => [...document.querySelectorAll('#view button')].find(b => b.textContent.startsWith('Dar 1')).scrollIntoView({ block: 'center' })); await foto(C, '14-cortesia');
  await boton(C, 'Dar 1 sesión de cortesía').click(); await boton(C, 'Toca otra vez para regalarle 1 sesión').click(); await ver(C, 'Sesión de cortesía lista');
  await K.waitForFunction(() => sesDe(S.perfil, S.acceso).rest === 1 && !restringido()); await ver(K, /Ya hiciste la de hoy/);
  igual('La cortesía no es ganancia', await C.evaluate(() => listaPagos().filter(p => p.cid === L).map(p => p.c)), [2]); igual('La cortesía no se ajusta como compra', await C.evaluate(() => comprasAjustables(S.clientes.find(c => c.id === L)).length), 1);
  await C.locator('details', { hasText: 'Compras (' }).locator('summary').click(); await boton(C, 'Quitar').click(); await boton(C, 'Toca otra vez').click(); await K.waitForFunction(() => restringido() === 'vencido');
  await C.evaluate(() => S.db.doc(`clientes/${L}/asignadas/${S.plantillas[1].id}`).delete()); await K.waitForFunction(() => S.asig.length === 1); await C.evaluate(() => { S.det = null; S.vista = null; irA('pagos'); });
  // Al día siguiente ya no entra
  igual('Al día siguiente', await K.evaluate(() => { const v = Date.now; Date.now = () => v() + 864e5; const r = restringido(); Date.now = v; return r; }), 'vencido');
  // Con plan mensual
  await C.evaluate(() => S.db.doc('acceso/' + L).set({ sesAnul: Object.fromEntries(accesoDe(L).sesLog.map(l => [l.id, 1])) , pagoHasta: Date.now() + 9 * 864e5, plan: 'rut' }, { merge: true }));
  await K.waitForFunction(() => planVigente(S.acceso)); 
  // Máximo 2 meses de plan por adelantado
  await C.evaluate(() => { cerrarHoja(); abrirCliente(L); }); const reg = async () => { await C.getByRole('button', { name: /^Rutina ₡/ }).click(); if (await C.getByRole('button', { name: /Toca otra vez para registrar/ }).count()) await C.getByRole('button', { name: /Toca otra vez para registrar/ }).click(); };
  await reg(); await ver(C, 'Plan activo hasta el'); await C.waitForFunction(() => topePlan(accesoDe(L))); const hasta = await C.evaluate(() => accesoDe(L).pagoHasta);
  await reg(); await ver(C, 'El máximo es 2 meses por adelantado'); igual('Tope de 2 meses', await C.evaluate(() => accesoDe(L).pagoHasta), hasta);
  await K.waitForFunction(() => topePlan(S.acceso)); await K.evaluate(() => abrirCompra('rut')); igual('El cliente no compra más de 2 meses', await K.locator('#cp-ok').count(), 0);
  await C.evaluate(() => S.db.doc('acceso/' + L).update({ pagoHasta: firebase.firestore.FieldValue.delete() })); await K.waitForFunction(() => !planVigente(S.acceso));
  // Entrenó y nadie marcó la sesión: Génesis lo ve
  await K.evaluate(() => S.db.doc(BASE()).update({ ultimo: Date.now() - 2 * 864e5, ultTitulo: 'Pierna' })); await C.evaluate(() => irA('pagos')); await ver(C, 'y no está marcada'); await C.evaluate(() => abrirCliente(L)); await ver(C, 'ese día no tiene sesión marcada'); await foto(C, '8-sin-marcar');
  // Seis semanas con la misma rutina: aviso, dejarla más tiempo, y cambiar ejercicios reinicia la cuenta
  const vieja = d => C.evaluate(d => S.db.doc(`clientes/${L}/asignadas/a1`).update({ fecha: Date.now() - d * 864e5 }), d);
  await vieja(41); await C.waitForFunction(() => S.det.asig[0].fecha < Date.now() - 40 * 864e5); igual('A las 5 semanas no avisa', await C.evaluate(() => !!rutVieja(S.clientes.find(c => c.id === L))), false);
  await vieja(43); await C.evaluate(() => { S.det = null; S.vista = null; irA('clientes'); }); await C.reload(); await ver(C, 'Lleva 6 semanas con «Empuje»'); await C.waitForTimeout(300); await foto(C, '11-seis-semanas');
  await C.evaluate(() => { window.L = S.clientes.find(c => c.alias === 'Laura').id; }); await boton(C, 'Dejarla 2 semanas más').click(); await ver(C, 'Te avisamos otra vez'); await C.getByText('Lleva 6 semanas').waitFor({ state: 'detached' });
  await C.evaluate(() => S.db.doc(`clientes/${L}/asignadas/a1`).update({ revisar: 1 })); await C.evaluate(() => abrirCliente(L)); await boton(C, 'Cambiar ejercicios').click();
  await C.evaluate(() => { const e = S.edit || S.draft; (e.ejercicios || S.draft.ejercicios).pop(); render(); }); await boton(C, 'Guardar', false).first().click(); await C.waitForFunction(() => S.det?.asig[0]?.desde > Date.now() - 6e4 && !S.det.asig[0].revisar);
  igual('Cambiar ejercicios reinicia', await C.evaluate(() => !!rutVieja(S.clientes.find(c => c.id === L))), false); await C.evaluate(() => { S.vista = null; abrirCliente(L); });
  // Cambiar la fecha de vencimiento
  await boton(C, 'Ajustar o anular compras').click(); const dia = await C.evaluate(() => fechaISO(Date.now() + 2 * 864e5)); await C.fill('#av-0', dia); await foto(C, '9-vencimiento'); await boton(C, 'Guardar').click(); await ver(C, 'Listo: vence el');
  await K.waitForFunction(() => diasPara(sesDe(S.perfil, S.acceso).vence.t) <= 3); igual('Aviso por vencer', await C.evaluate(() => estadoSes(S.clientes.find(c => c.id === L)).cls), 'alerta');
  // Vencido: se cierra aunque queden sesiones, y las nuevas no reviven las viejas
  const id = await C.evaluate(() => Object.keys(accesoDe(L).sesAprob)[0]);
  await C.evaluate(id => S.db.doc('acceso/' + L).set({ sesAprob: { [id]: { v: Date.now() - 864e5 } } }, { merge: true }), id); await K.waitForFunction(() => restringido() === 'vencido');
  await K.evaluate(() => irA('hoy')); await ver(K, 'Tu paquete de sesiones venció el'); await foto(K, '10-vencido');
  // Cuentas de paquetes, sin base de datos
  igual('Cuentas', await K.evaluate(() => { const h = Date.now(), D = 864e5, f = (ap, log, ex = {}) => { const s = sesDe({}, { sesAprob: ap, sesLog: log.map((t, i) => ({ id: 'l' + i, t: h + t * D })), ...ex }); return [s.rest, s.tot, s.perdidas]; };
    return { sinFecha: f({ a: { c: 4 } }, [-90, -60]), dos: f({ a: { c: 4, v: h + 5 * D }, b: { c: 8, v: h + 30 * D } }, [-1]), viejoYNuevo: f({ a: { c: 4, v: h - 10 * D }, b: { c: 8, v: h + 20 * D } }, [-20, -1]), debe: f({ a: { c: 1, v: h + D } }, [-2, -1]), pagaDeuda: f({ a: { c: 1, v: h + D }, b: { c: 4, v: h + 30 * D } }, [-2, -1]), antes: f({}, [-1], { sesCompradas: 5 }) }; }),
    { sinFecha: [2, 4, 0], dos: [11, 12, 0], viejoYNuevo: [7, 8, 3], debe: [-1, 1, 0], pagaDeuda: [3, 5, 0], antes: [4, 5, 0] });
} catch (e) { mal.push('FALLÓ el recorrido: ' + e.message.split('\n').slice(0, 3).join(' | ')); let i = 0; for (const p of b.contexts().flatMap(c => c.pages())) await p.screenshot({ path: `${OUT}/sesiones-fallo-${i++}.png` }).catch(() => {}); }
console.log(mal.length ? 'PROBLEMAS (sesiones):\n' + mal.join('\n') : 'Sesiones OK');
await b.close(); process.exit(mal.length ? 1 : 0);
