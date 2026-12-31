// Horas de entreno: Génesis las pone, el cliente las ve y la app avisa al programa de recordatorios. Se corre con:  bash pruebas/correr.sh horas.test.mjs
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const NM = new URL('./node_modules/firebase/', import.meta.url).pathname;
const OUT = new URL('./capturas', import.meta.url).pathname; mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
const mal = [], av = [];
const igual = (que, dio, esperado) => { if (JSON.stringify(dio) !== JSON.stringify(esperado)) mal.push(`${que}: esperaba ${JSON.stringify(esperado)} y dio ${JSON.stringify(dio)}`); };
async function nueva(nombre) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'es-CR', timezoneId: 'America/Costa_Rica', serviceWorkers: 'block' });
  await ctx.route(u => !/^http:\/\/(127\.0\.0\.1|localhost):/.test(u.href), async r => {
    const u = r.request().url();
    if (u.startsWith('https://www.gstatic.com/firebasejs/')) return r.fulfill({ path: NM + u.split('/').pop(), contentType: 'text/javascript' });
    if (u.startsWith('https://script.google.com/')) { av.push(JSON.parse(r.request().postData())); return r.fulfill({ status: 200, body: 'ok' }); }
    if (globalThis.externo) return globalThis.externo(r, u);
    return r.abort();
  });
  const p = await ctx.newPage(); p.setDefaultTimeout(10000);
  p.on('pageerror', e => mal.push(`[${nombre}] error JS: ${e.message}`));
  await p.goto('http://localhost:8766/'); return p;
}
const ver = (p, t) => p.getByText(t).first().waitFor();
const al = (p, q) => p.evaluate(q => ((/^[.#]/.test(q) && document.querySelector(q)) || [...document.querySelectorAll('#view b')].find(x => x.textContent === q)).scrollIntoView({ block: 'center' }), q);
const cuerpo = p => p.innerText('body');
const foto = (p, n) => p.screenshot({ path: `${OUT}/horas-${n}.png` });
async function cuenta(p, nombre, mail) {
  await p.getByText('Soy nuevo: crear cuenta').click(); await p.fill('#anom', nombre); await p.fill('#amail', mail);
  await p.getByRole('radio', { name: 'Mujer' }).click(); await p.fill('#aclave', 'Pesas-2026!'); await p.click('#abtn');
}
if (process.env.FOTOS) await import(process.env.FOTOS);
const boton = (p, name, exact = true) => p.getByRole('button', { name, exact });
try {
  const C = await nueva('coach'); await cuenta(C, 'Génesis', 'coach@genefit.test'); await C.getByText('Soy el coach').click(); await ver(C, 'Mis clientes');
  await C.evaluate(() => cargarEjemplos());
  const K = await nueva('laura'); await cuenta(K, 'Laura', 'laura@genefit.test'); await ver(K, 'Elegir Rutina');
  await C.waitForFunction(() => { window.L = S.clientes.find(x => x.alias === 'Laura')?.id; return !!L; });
  await C.evaluate(() => S.db.doc('acceso/' + L).set({ sesAprob: { p: { c: 8, t: Date.now(), f: Date.now(), v: Date.now() + 20 * 864e5 } } }));
  await K.evaluate(() => { ls.set('gf-saludo-' + S.me, true); return S.db.doc(BASE()).update({ ficha: { edad: 30, fecha: Date.now(), tiempo: '1 a 3 años', nivel: 'Intermedio', exp: ['Ninguna'], pat: ['Ninguna'], les: ['Ninguna'] } }); });
  const espera = async (que, f) => { for (let i = 0; i < 60; i++) { const x = f(); if (x) return x; await new Promise(r => setTimeout(r, 200)); } mal.push('No llegó: ' + que); return {}; };
  const uidL = await C.evaluate(() => L), hoy = await C.evaluate(() => hoyDow()), otro = (hoy + 3) % 7, dias = [hoy, otro].sort();
  // Sin horas todavía, abrir la app ya anota el correo del cliente
  await espera('correo anotado', () => av.find(x => x.tipo === 'horario' && !x.cid));
  // Génesis pone días y horas: la primera hora se copia a los demás días y cada una se cambia aparte
  await C.evaluate(() => S.db.doc(`clientes/${L}/asignadas/a1`).set({ nombre: 'Empuje', ejercicios: S.plantillas[0].ejercicios, dias: [], fecha: Date.now() }));
  await C.evaluate(() => { abrirCliente(L); }); await C.waitForFunction(() => S.asigDe?.[L]?.length); await boton(C, 'Programar').click(); await ver(C, 'Días y horas de Laura');
  for (const d of dias) await C.locator('.sheet').getByRole('button', { name: await C.evaluate(d => NOMDIA[d], d), exact: true }).click();
  await C.selectOption(`#hr-${hoy}`, '18:00'); igual('Se copia', await C.inputValue(`#hr-${otro}`), '18:00'); await C.selectOption(`#hr-${otro}`, '06:30'); igual('Se cambia aparte', await C.inputValue(`#hr-${hoy}`), '18:00');
  await foto(C, '1-programar'); await boton(C, 'Guardar').click(); await ver(C, 'Días guardados');
  igual('Guardado', await C.evaluate(async () => { const a = (await S.db.doc('acceso/' + L).get()).data(); return [a.dias, Object.fromEntries(Object.entries(a.horas).filter(x => x[1]))]; }), [dias, { [hoy]: '18:00', [otro]: '06:30' }]);
  const chat = await K.waitForFunction(() => S.msgs?.at(-1)?.texto).then(x => x.jsonValue()); if (!/a las 6:00 p\. m\./.test(chat) || !/a las 6:30 a\. m\./.test(chat)) mal.push('Mensaje: ' + chat);
  // La app le avisa al programa: la coach por el cliente, y el cliente por sí mismo
  const deC = await espera('aviso de la coach', () => av.find(x => x.tipo === 'horario' && x.cid === uidL)); igual('Con vencimiento', deC.hasta > Date.now(), true); igual('Sin correo ajeno', 'sub' in deC, false);
  const deK = await espera('aviso del cliente', () => av.find(x => x.tipo === 'horario' && !x.cid && x.hasta)); igual('Encendido', deK.off, false);
  igual('Lo que arma el aviso', await K.evaluate(async () => (await (await caches.open('gf-datos')).match('./recordatorio.json')).json()), { n: 'Laura', horas: { [hoy]: '18:00', [otro]: '06:30' } });
  // El cliente ve la hora
  await K.evaluate(() => irA('hoy')); await ver(K, /Rutina de hoy, 6:00 p\. m\./); await ver(K, /Tus días:/); await K.evaluate(() => scrollTo(0, 0)); await foto(K, '2-hoy');
  // Avisos en el teléfono: se activan con un toque
  await K.evaluate(() => { Notification.requestPermission = async () => { Object.defineProperty(Notification, 'permission', { get: () => 'granted', configurable: true }); return 'granted'; };
    Object.defineProperty(Notification, 'permission', { get: () => 'default', configurable: true }); let s = null; const pm = { getSubscription: async () => s, subscribe: async o => s = { endpoint: 'https://fcm.googleapis.com/fcm/send/prueba123', options: o, unsubscribe: async () => { s = null; window.suelto = true; } } };
    navigator.serviceWorker.getRegistration = async () => ({ pushManager: pm }); render(); });
  await al(K, 'Recordatorio en este teléfono'); await foto(K, '3-activar'); await boton(K, 'Recibirlo en este teléfono').click(); await ver(K, 'Listo: te avisamos en este teléfono');
  await espera('teléfono anotado', () => av.find(x => x.sub === 'https://fcm.googleapis.com/fcm/send/prueba123')); igual('La tarjeta se va', await K.getByText('Recordatorio en este teléfono').count(), 0);
  // Se apagan desde la cuenta
  await K.evaluate(() => abrirCuenta()); await ver(K, 'Te llegan a este teléfono'); await K.waitForTimeout(400); await foto(K, '4-cuenta'); await K.getByRole('switch', { name: 'Recordatorios de entreno' }).click(); await ver(K, 'Apagados');
  igual('Apagar', !!(await espera('apagado', () => av.find(x => x.off && x.quita))).off, true); await K.evaluate(() => cerrarHoja());
  // Agenda de Génesis
  await C.evaluate(() => { cerrarHoja(); cerrarCliente(); irA('clientes'); }); await ver(C, 'Agenda'); await C.locator('.agd .pRow').getByText('Laura').waitFor(); igual('Hora en la agenda', (await C.innerText('.agd .hh')).replace(/\s+/g, ' '), '6:00 p. m.'); await al(C, '.agd'); await foto(C, '5-agenda');
  await C.locator('.agd .dd button').nth((hoy + 1) % 7).click(); await ver(C, 'Nadie tiene entreno el'); await C.locator('.agd .dd button').nth(otro).click(); igual('Otro día', (await C.innerText('.agd .hh')).replace(/\s+/g, ' '), '6:30 a. m.');
  // Al confirmar otra compra propone los mismos días y horas
  await K.evaluate(() => S.db.doc(BASE()).update({ ses: { compradas: 0, log: [], paq: [{ id: 'c2', t: Date.now(), c: 4, m: 'sinpe', ref: '1' }] } })); await C.waitForFunction(() => sesCli(S.clientes.find(c => c.id === L)).pend);
  await C.evaluate(() => abrirCliente(L)); await boton(C, 'Aceptar pago').waitFor(); igual('Propone la hora', await C.inputValue(`#hr-${otro}`), '06:30'); await C.selectOption(`#hr-${otro}`, '07:00'); await al(C, `#hr-${hoy}`); await foto(C, '6-pago'); await boton(C, 'Aceptar pago').click();
  await K.waitForFunction(o => horaDe(S.acceso, o) === '07:00', otro);
  // Suspender corta los recordatorios
  await C.evaluate(() => S.db.doc('acceso/' + L).set({ bloqueado: true }, { merge: true })); await espera('suspendido', () => av.find(x => x.cid === uidL && x.hasta === 0));
  // Al salir, el teléfono se suelta
  igual('Al salir', await K.evaluate(async () => { ls.set('gf-rec-off', false); await suscribir(); await soltarAvisos(); return [window.suelto, await caches.has('gf-datos')]; }), [true, false]);
} catch (e) { mal.push('FALLÓ el recorrido: ' + e.message.split('\n').slice(0, 3).join(' | ')); let i = 0; for (const p of b.contexts().flatMap(c => c.pages())) await p.screenshot({ path: `${OUT}/horas-fallo-${i++}.png` }).catch(() => {}); }
console.log(mal.length ? 'PROBLEMAS (horas):\n' + mal.join('\n') : 'Horas OK');
await b.close(); process.exit(mal.length ? 1 : 0);
