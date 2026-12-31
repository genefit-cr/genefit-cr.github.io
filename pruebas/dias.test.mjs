// Días de entreno: con sesiones, una rutina por día en los días programados, con reposición y día extra; con plan, sin límite. Se corre con:  bash pruebas/correr.sh dias.test.mjs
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
const foto = (p, n) => p.screenshot({ path: `${OUT}/dias-${n}.png` });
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
  // Las reglas, con reloj fijo: miércoles 6 de enero de 2027
  const R = await K.evaluate(() => { const g = { asig: S.asig, hist: S.hist, acc: S.acceso, now: Date.now };
    const t = (dia, h = 10) => new Date(2027, 0, 4 + dia, h).getTime(), A = (id, ...dias) => ({ id, nombre: id, dias, ejercicios: [] }), H = (id, f, x = {}) => ({ id: 'h' + f, rutina: id, asig: id, fecha: f, ini: f, ...x });
    const paq = { c: 12, f: t(-1, 9), t: t(-1, 9), v: t(27) };
    const pon = (ahora, asig, hist = [], extra, mas = {}) => { Date.now = () => ahora; S.asig = asig; S.hist = hist.sort((a, b) => b.fecha - a.fecha); S.acceso = { sesAprob: { p: paq }, extra, ...mas }; const r = rutinaDeHoy(); return [asig.filter(a => estadoRut(a).ok).map(a => a.id).join('+'), r.id, r.e.ok]; };
    const LMV = [A('Lun', 0), A('Mie', 2), A('Vie', 4)], AB = [A('A'), A('B')], P = { dias: [0, 2, 4] }, abre = () => diaAbierto(), o = {
      suDia: pon(t(2), LMV, [H('Lun', t(0))]), yaHecha: pon(t(2, 18), LMV, [H('Lun', t(0)), H('Mie', t(2))]), falto: pon(t(2), LMV), repone: pon(t(3), LMV, [H('Mie', t(2))]), descanso: pon(t(3), LMV, [H('Lun', t(0)), H('Mie', t(2))]),
      otraSemana: pon(t(8), LMV, [H('Lun', t(0)), H('Mie', t(2)), H('Lun', t(7))]), yaRepuso: pon(t(5), LMV, [H('Mie', t(2)), H('Lun', t(3)), H('Vie', t(4))]), extra: pon(t(2, 18), LMV, [H('Lun', t(0)), H('Mie', t(2))], t(2, 12)), extraGastado: pon(t(2, 20), LMV, [H('Lun', t(0)), H('Mie', t(2)), H('Vie', t(2, 18))], t(2, 12)), extraDeAyer: pon(t(3), LMV, [H('Lun', t(0)), H('Mie', t(2))], t(2, 12)),
      sinDias: pon(t(2), AB, [H('A', t(1))]), sinDiasHecha: pon(t(2, 18), AB, [H('A', t(2))]), medianoche: pon(t(3, 8), [A('Mie', 2), A('Jue', 3)], [H('Mie', t(3, 0), { ini: t(2, 23) })]),
      viejo: pon(t(2, 18), LMV, [H('Mie', t(2), { asig: undefined, ini: undefined }), H('Lun', t(0))]), porSuCuenta: pon(t(2, 18), LMV, [H('Mie', t(2), { asig: '' }), H('Lun', t(0))]),
      progSuDia: pon(t(2), AB, [H('A', t(0))], 0, P), progOtroDia: [...pon(t(1), AB, [H('A', t(0))], 0, P), abre(), proxDia()], progRepone: [...pon(t(1), AB, [], 0, P), abre()], progMezcla: pon(t(2), [A('A'), A('Mie', 2)], [H('A', t(0))], 0, P),
      marcada: pon(t(1), AB, [], 0, { ...P, sesLog: [{ id: 's', t: t(0) }] }), marcadaHoy: pon(t(1), AB, [H('A', t(0))], 0, { ...P, sesLog: [{ id: 's', t: t(1, 9) }] }), nuevoPrograma: pon(t(3), AB, [], 0, { ...P, diasT: t(2, 20) }),
      cortesia: pon(t(1), AB, [], 0, { ...P, sesAprob: { x: { c: 1, t: t(1), f: t(1), v: t(27), cortesia: true } } }),
      planOtroDia: pon(t(3), LMV, [H('Lun', t(0)), H('Mie', t(2))], 0, { ...P, pagoHasta: t(20) }), planDosVeces: pon(t(2, 18), LMV, [H('Lun', t(0)), H('Mie', t(2))], 0, { ...P, pagoHasta: t(20) }), planVencido: pon(t(3), LMV, [H('Lun', t(0)), H('Mie', t(2))], 0, { pagoHasta: t(1) }) };
    Date.now = g.now; S.asig = g.asig; S.hist = g.hist; S.acceso = g.acc; return o; });
  const TODAS = 'Lun+Mie+Vie';
  igual('Reglas de días', R, { suDia: ['Mie', 'Mie', true], yaHecha: ['', 'Vie', false], falto: ['Lun+Mie', 'Mie', true], repone: ['Lun', 'Lun', true], descanso: ['', 'Vie', false],
    otraSemana: ['Vie', 'Vie', true], yaRepuso: ['', 'Lun', false], extra: [TODAS, 'Vie', true], extraGastado: ['', 'Vie', false], extraDeAyer: ['', 'Vie', false],
    sinDias: ['A+B', 'B', true], sinDiasHecha: ['', 'B', false], medianoche: ['Jue', 'Jue', true], viejo: ['', 'Vie', false], porSuCuenta: ['Mie', 'Mie', true],
    progSuDia: ['A+B', 'B', true], progOtroDia: ['', 'B', false, false, 'mañana'], progRepone: ['A+B', 'A', true, true], progMezcla: ['Mie', 'Mie', true],
    marcada: ['', 'A', false], marcadaHoy: ['A+B', 'B', true], nuevoPrograma: ['', 'A', false], cortesia: ['A+B', 'A', true],
    planOtroDia: [TODAS, 'Vie', true], planDosVeces: [TODAS, 'Vie', true], planVencido: ['', 'Vie', false] });
  // En la app: tres rutinas, una es la de hoy
  await C.evaluate(async () => { const d = hoyDow(); for (const [i, p] of S.plantillas.slice(0, 3).entries()) { const { id, orden, ...x } = p; await S.db.doc(`clientes/${L}/asignadas/a${i}`).set({ ...x, dias: [(d + i) % 7], fecha: Date.now() + i }); } });
  await K.waitForFunction(() => S.asig.length === 3 && !restringido()); await K.evaluate(() => { S.hist.length || irA('hoy'); });
  const futuras = await K.evaluate(() => S.asig.filter(a => !estadoRut(a).ok).map(a => a.id)); for (const id of futuras) { await K.evaluate(id => iniciar('asig', id), id); igual('Empieza la de otro día', await K.evaluate(() => !!S.ses), false); }
  await K.evaluate(() => { iniciar('asig', 'a0'); S.ses.ejercicios[0].sets[0].kg = 20; marcar(0, 0); S.ses.descFin = 0; abrirTerminar(); }); await K.click('#btnGuardar'); await K.waitForFunction(() => !S.ses && S.hist.length === 1);
  igual('Guarda de qué rutina y día es', await K.evaluate(() => [S.hist[0].asig, S.hist[0].ini <= S.hist[0].fecha]), ['a0', true]);
  await K.evaluate(() => { cerrarHoja(); irA('hoy'); }); await ver(K, /Ya hiciste la de hoy/); igual('Empezar tras la de hoy', await K.evaluate(() => S.asig.filter(a => estadoRut(a).ok).length), 0); await K.waitForTimeout(3000); await K.evaluate(() => scrollTo(0, 0)); await foto(K, '1-hecha');
  await K.evaluate(() => { editarEntreno(S.hist[0].id); abrirTerminar(); }); await K.click('#btnGuardar'); await ver(K, 'Cambios guardados'); igual('Editar no pierde la rutina', await K.evaluate(() => S.hist[0].asig), 'a0');
  // Día extra: una más, y se cierra
  await C.evaluate(() => { cerrarHoja(); abrirCliente(L); }); await boton(C, 'Abrir un día extra hoy').waitFor(); await C.waitForTimeout(1500); await C.evaluate(() => [...document.querySelectorAll('#view button')].find(b => b.textContent.startsWith('Abrir un día')).scrollIntoView({ block: 'center' })); await C.waitForTimeout(300); await foto(C, '2-extra');
  await boton(C, 'Abrir un día extra hoy').click(); await C.getByRole('button', { name: /^Toca otra vez: hoy/ }).click(); await ver(C, 'Hoy le abriste un día extra');
  await K.waitForFunction(() => S.acceso.extra); await K.evaluate(() => { irA('hoy'); }); await ver(K, 'Día extra'); await K.waitForTimeout(3000); await foto(K, '3-extra-cliente');
  await K.evaluate(() => { iniciar('asig', 'a1'); S.ses.ejercicios[0].sets[0].kg = 20; marcar(0, 0); S.ses.descFin = 0; abrirTerminar(); }); await K.click('#btnGuardar'); await K.waitForFunction(() => !S.ses && S.hist.length === 2); igual('El extra es uno solo', await K.evaluate(() => S.asig.filter(a => estadoRut(a).ok).length), 0);
  // Génesis programa los días y qué rutina toca cada uno; el cliente lo ve y fuera de esos días no se abre nada
  await C.evaluate(() => { cerrarHoja(); abrirCliente(L); }); await boton(C, 'Cambiar días').click(); await ver(C, 'Días de Laura');
  await C.evaluate(() => { const d = hoyDow(); S.prog.dias = [(d + 2) % 7, (d + 4) % 7].sort(); S.prog.rut = { [(d + 2) % 7]: 'a2' }; pintarPrograma(); }); await C.waitForTimeout(3000); await foto(C, '4-programa'); await boton(C, 'Guardar días').click(); await ver(C, 'Días guardados');
  await K.waitForFunction(() => S.acceso.dias?.length === 2 && S.asig.find(a => a.id === 'a0').dias.length === 0); igual('Rutina del día', await K.evaluate(() => [S.asig.find(a => a.id === 'a2').dias[0], S.acceso.diasT > 0]), [await K.evaluate(() => (hoyDow() + 2) % 7), true]);
  igual('Mañana no se abre nada', await K.evaluate(() => { const v = Date.now, r = []; Date.now = () => v() + 864e5; for (const x of [['asig', 'a2'], ['asig', 'a0'], ['libre']]) { iniciar(...x); r.push(!!S.ses); } Date.now = v; return r; }), [false, false, false]);
  igual('En su día sí', await K.evaluate(() => { const v = Date.now; Date.now = () => v() + 2 * 864e5; const r = S.asig.filter(a => estadoRut(a).ok).map(a => a.id); Date.now = v; return r; }), ['a2']);
  await K.evaluate(() => irA('hoy')); await ver(K, 'Tus días:'); await K.waitForTimeout(3000); await foto(K, '5-tus-dias');
  // Con plan vigente entrena sin límite, aunque ya entrenó hoy
  await C.evaluate(() => S.db.doc('acceso/' + L).set({ pagoHasta: Date.now() + 20 * 864e5, plan: 'rut' }, { merge: true })); await K.waitForFunction(() => planVigente(S.acceso)); await K.evaluate(() => irA('hoy')); await ver(K, 'Tu siguiente rutina');
  igual('Con plan, todo abierto', await K.evaluate(() => S.asig.filter(a => estadoRut(a).ok).length), 3); await C.evaluate(() => { cerrarHoja(); S.det = null; S.vista = null; irA('pagos'); }); await ver(C, 'Entrena cuando quiera'); await foto(C, '6-lista');
  await C.evaluate(() => S.db.doc('acceso/' + L).update({ pagoHasta: firebase.firestore.FieldValue.delete() })); await C.waitForFunction(() => !planVigente(accesoDe(L)));
  // Al asignar, avisa si ese día ya tiene otra o si no es uno de sus días
  await C.evaluate(() => { S.asigDe[L] = [{ id: 'otra', nombre: 'Pierna', dias: [0], ejercicios: [] }]; abrirAsignar(S.plantillas[0].id, L); S.asg.dias.add(0); pintarAsignar(); }); await ver(C, 'Laura ya tiene «Pierna» el lunes'); await C.evaluate(() => { S.asg.dias = new Set([(hoyDow() + 3) % 7]); pintarAsignar(); }); await ver(C, 'Laura no entrena');
} catch (e) { mal.push('FALLÓ el recorrido: ' + e.message.split('\n').slice(0, 3).join(' | ')); let i = 0; for (const p of b.contexts().flatMap(c => c.pages())) await p.screenshot({ path: `${OUT}/dias-fallo-${i++}.png` }).catch(() => {}); }
console.log(mal.length ? 'PROBLEMAS (dias):\n' + mal.join('\n') : 'Días OK');
await b.close(); process.exit(mal.length ? 1 : 0);
