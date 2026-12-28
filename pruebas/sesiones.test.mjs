// Paquetes de sesiones: el cliente pide empezar, Génesis autoriza o marca, y el paquete vence al mes. Se corre con:  bash pruebas/correr.sh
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
  await boton(K, 'Comprar sesiones').click(); await boton(K, '1').click(); await ver(K, 'Las que no uses en ese mes se vencen'); await K.fill('#cp-c', '2'); await K.locator('#cp-c').blur(); await foto(K, '1-comprar');
  await boton(K, 'Comprar 2 sesiones').click();
  await K.fill('#f-edad', '34'); for (const [f, v] of [['tiempo', '1 a 3 años'], ['nivel', 'Intermedio'], ['exp', 'Pesas o gimnasio'], ['pat', 'Ninguna'], ['les', 'Ninguna']]) await K.locator(`[data-f="${f}"][data-v="${v}"]`).click();
  await K.check('#f-acepto'); await K.click('#f-btn'); await ver(K, 'Cancelar esta compra');
  // Al aceptar el pago corre 1 mes
  await C.waitForFunction(() => { const c = S.clientes.find(x => x.alias === 'Laura'); if (!c || !sesCli(c).pend) return false; window.L = c.id; return true; });
  await C.evaluate(() => { const [p] = S.plantillas; const { id, orden, ...d } = p; return S.db.doc(`clientes/${L}/asignadas/a1`).set({ ...d, fecha: Date.now() }); });
  await C.evaluate(() => abrirCliente(L)); await ver(C, 'tiene 1 mes para usarlas'); await boton(C, 'Aceptar pago').click(); await ver(C, 'Pago confirmado: 2 sesiones');
  await K.waitForFunction(() => sesDe(S.perfil, S.acceso).rest === 2 && S.asig.length);
  igual('Vence en 1 mes', await K.evaluate(() => sesDe(S.perfil, S.acceso).vence), await K.evaluate(() => ({ t: unMesDespues(Date.now()), n: 2 })));
  igual('Mensaje de la compra', /Tienes hasta el .* para usarlas/.test(await K.evaluate(() => S.perfil.ultMsg.texto)), true);
  await K.evaluate(() => { ls.set('gf-saludo-' + S.me, true); irA('hoy'); }); await ver(K, 'Vencen el');
  // Sin autorización no se entrena de ninguna forma
  for (const a of [['asig', 'a1'], ['libre']]) { await K.evaluate(a => iniciar(...a), a); igual('Entrena sin autorización: ' + a[0], await K.evaluate(() => !!S.ses), false); }
  await foto(K, '2-pedir'); await C.evaluate(() => irA('pagos')); await boton(K, 'Pedir autorización').click(); await ver(K, 'Esperando a Génesis'); await K.locator('#sheet').waitFor({ state: 'hidden' }); await foto(K, '3-esperando');
  // Rechazar no descuenta
  await ver(C, 'Laura quiere empezar su sesión'); await ver(C, 'Quieren empezar su sesión'); await foto(C, '4-solicitud');
  await boton(C, 'Rechazar').click(); await boton(C, 'Toca otra vez').click(); await ver(K, 'Génesis no autorizó tu solicitud'); igual('Rechazar descuenta', await K.evaluate(() => sesDe(S.perfil, S.acceso).rest), 2);
  // El cliente no se puede autorizar solo
  igual('Se autoriza solo', await K.evaluate(() => S.db.doc('acceso/' + S.me).set({ sesLog: [{ id: 'z', t: Date.now() }] }, { merge: true }).then(() => 'pasó', e => e.code)), 'permission-denied');
  await K.evaluate(() => S.db.doc(BASE()).update({ ses: { ...S.perfil.ses, log: [{ id: 'yo', t: Date.now() }] } })); await K.waitForFunction(() => S.perfil.ses.log.length); igual('Anotarse una sesión no abre la rutina', await K.evaluate(() => faltaSesion()), true);
  await C.evaluate(() => S.db.doc('acceso/' + L).set({ sesAnul: { yo: 1 } }, { merge: true })); await K.waitForFunction(() => sesDe(S.perfil, S.acceso).rest === 2);
  // Pide otra vez, se cancela, y a la tercera Génesis autoriza
  const pide = async () => { await K.locator('section', { hasText: 'Tus sesiones con' }).getByRole('button', { name: 'Empezar sesión con Génesis' }).click(); await boton(K, 'Pedir autorización').click(); await ver(K, 'Esperando a Génesis'); };
  await pide(); await boton(C, 'Autorizar').waitFor(); await boton(K, 'Cancelar solicitud').click(); await C.waitForFunction(() => !S.clientes.some(pideHoy));
  await pide(); await boton(C, 'Autorizar').click(); await ver(C, 'Sesión autorizada. Le queda 1.');
  await ver(K, 'Sesión de hoy autorizada ✓'); await foto(K, '5-autorizada'); igual('Descuenta 1', await K.evaluate(() => sesDe(S.perfil, S.acceso).rest), 1);
  await K.evaluate(() => iniciar('asig', 'a1')); igual('Abre la rutina', await K.evaluate(() => !!S.ses), true); await K.evaluate(() => { S.ses = null; guardarSes(); S.vista = null; irA('hoy'); });
  // Marcar otra el mismo día pide confirmar; la última del paquete no cierra el acceso ese día
  await C.evaluate(() => irA('pagos')); await foto(C, '6-lista'); await boton(C, 'Marcar sesión').click(); await foto(C, '7-marcar'); await boton(C, 'Descontar 1 sesión').click(); await C.getByRole('button', { name: 'Ya tiene una sesión ese día' }).click(); await ver(C, 'Le quedan 0.');
  await K.waitForFunction(() => sesDe(S.perfil, S.acceso).rest === 0); igual('La última sesión cierra el acceso ese día', await K.evaluate(() => restringido()), null);
  // Al día siguiente ya no entra
  igual('Al día siguiente', await K.evaluate(() => { const v = Date.now; Date.now = () => v() + 864e5; const r = restringido(); Date.now = v; return r; }), 'vencido');
  // Con plan mensual se entrena sin pedir nada
  await C.evaluate(() => S.db.doc('acceso/' + L).set({ sesAnul: Object.fromEntries(accesoDe(L).sesLog.map(l => [l.id, 1])) , pagoHasta: Date.now() + 9 * 864e5, plan: 'rut' }, { merge: true }));
  await K.waitForFunction(() => planVigente(S.acceso)); igual('Con plan no hace falta autorización', await K.evaluate(() => [!!sesionHoy(S.perfil, S.acceso), faltaSesion()]), [false, false]);
  // Máximo 2 meses de plan por adelantado
  await C.evaluate(() => { cerrarHoja(); abrirCliente(L); }); const reg = async () => { await C.getByRole('button', { name: /^Rutina ₡/ }).click(); if (await C.getByRole('button', { name: /Toca otra vez para registrar/ }).count()) await C.getByRole('button', { name: /Toca otra vez para registrar/ }).click(); };
  await reg(); await ver(C, 'Plan activo hasta el'); await C.waitForFunction(() => topePlan(accesoDe(L))); const hasta = await C.evaluate(() => accesoDe(L).pagoHasta);
  await reg(); await ver(C, 'El máximo es 2 meses por adelantado'); igual('Tope de 2 meses', await C.evaluate(() => accesoDe(L).pagoHasta), hasta);
  await K.waitForFunction(() => topePlan(S.acceso)); await K.evaluate(() => abrirCompra('rut')); igual('El cliente no compra más de 2 meses', await K.locator('#cp-ok').count(), 0);
  await C.evaluate(() => S.db.doc('acceso/' + L).update({ pagoHasta: firebase.firestore.FieldValue.delete() })); await K.waitForFunction(() => faltaSesion());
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
