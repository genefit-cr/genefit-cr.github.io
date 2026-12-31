// Calificación de la entrenadora: la clienta califica, la coach ve el promedio y la clienta la cambia o la quita.
// Se corre con:  bash pruebas/correr.sh calificacion.test.mjs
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
    return u.startsWith('https://www.gstatic.com/firebasejs/') ? r.fulfill({ path: NM + u.split('/').pop(), contentType: 'text/javascript' }) : r.abort();
  });
  const p = await ctx.newPage(); p.setDefaultTimeout(10000);
  p.on('pageerror', e => mal.push(`[${nombre}] error JS: ${e.message}`));
  await p.goto('http://localhost:8766/'); return p;
}
const ver = (p, t) => p.getByText(t).first().waitFor();
const foto = (p, n) => p.screenshot({ path: `${OUT}/calificacion-${n}.png` });
async function cuenta(p, nombre, mail) {
  await p.getByText('Soy nuevo: crear cuenta').click(); await p.fill('#anom', nombre); await p.fill('#amail', mail);
  await p.getByRole('radio', { name: 'Mujer' }).click(); await p.fill('#aclave', 'Pesas-2026!'); await p.click('#abtn');
}
try {
  const C = await nueva('coach'); await cuenta(C, 'Génesis', 'coach@genefit.test'); await C.getByText('Soy el coach').click(); await ver(C, 'Mis clientes');
  await ver(C, 'Todavía nadie te ha calificado');
  const K = await nueva('laura'); await cuenta(K, 'Laura', 'laura@genefit.test');
  await K.waitForFunction(() => S.perfil && S.resena === null);
  await K.evaluate(() => S.db.doc(BASE()).update({ ficha: { edad: 30, tiempo: 'x', nivel: 'Principiante', exp: ['Gimnasio'], pat: ['Ninguna'], patNota: '', les: ['Ninguna'], lesNota: '', fecha: Date.now(), acepto: Date.now() } }));
  await C.waitForFunction(() => S.clientes.some(c => c.alias === 'Laura'));
  await C.evaluate(() => { window.L = S.clientes.find(c => c.alias === 'Laura').id; return S.db.doc('acceso/' + L).set({ autorizado: true, alias: 'Laura' }); });
  await K.waitForFunction(() => S.acceso?.autorizado);
  const boton = K.getByRole('button', { name: 'Calificar a Génesis' });
  // Sin haber entrenado no puede calificar
  await K.evaluate(() => irA('coach')); await ver(K, 'Mensajes'); igual('Califica sin entrenar', await boton.count(), 0);
  const entreno = i => K.evaluate(i => S.db.doc(BASE() + '/historial/h' + i).set({ titulo: 'Pierna', rutina: 'Pierna', fecha: Date.now() - i * 864e5, min: 40, series: 3, reps: 30, volumen: 900, ejercicios: [], prs: [], nota: '', detalle: [] }), i);
  await entreno(1); await boton.waitFor();
  await K.evaluate(() => irA('hoy')); igual('Pide muy pronto en Hoy', await K.getByText('¿Cómo te va con Génesis?').count(), 0);
  await entreno(2); await entreno(3); await ver(K, 'Ya llevas 3 entrenos');
  // Sin estrellas no se envía
  await K.getByRole('button', { name: 'Calificar', exact: true }).click(); await K.click('#rs-ok'); await ver(K, 'Elige de 1 a 5 estrellas');
  const est = (g, n) => K.getByRole('radiogroup', { name: g }).getByRole('radio').nth(n - 1).click();
  await est('Calificación general', 4); await est('Rutinas', 5); await est('Puntualidad', 3); await est('Puntualidad', 3);
  await K.fill('#rs-c', 'Explica <b>muy</b> bien'); await foto(K, '1-formulario'); await K.click('#rs-ok');
  await K.waitForFunction(() => S.resena?.estrellas === 4); igual('Aspecto desmarcado', await K.evaluate(() => S.resena.asp), { rutinas: 5 });
  igual('Hoy deja de pedirla', await K.getByText('Ya llevas 3 entrenos').count(), 0);
  // La coach
  await ver(C, '1 nueva'); await foto(C, '2-panel'); await C.getByText('Tu calificación').click();
  await C.locator('#sheet').getByText('«Explica <b>muy</b> bien»').waitFor(); await foto(C, '3-comentarios'); await C.evaluate(() => cerrarHoja());
  igual('Sigue como nueva', await C.getByText('1 nueva').count(), 0);
  await C.evaluate(() => abrirCliente(L)); await ver(C, 'Cómo te calificó'); await C.evaluate(() => cerrarCliente());
  // Cambiarla y quitarla
  await K.evaluate(() => irA('coach')); await K.getByRole('button', { name: 'Cambiar' }).click(); igual('Conserva el comentario', await K.inputValue('#rs-c'), 'Explica <b>muy</b> bien');
  await est('Calificación general', 2); await K.click('#rs-ok'); await C.waitForFunction(() => S.resenas.length === 1 && S.resenas[0].estrellas === 2);
  await K.getByRole('button', { name: 'Cambiar' }).click(); await K.getByRole('button', { name: 'Quitar mi calificación' }).click(); await K.getByRole('button', { name: 'Toca otra vez para quitarla' }).click();
  await ver(C, 'Todavía nadie te ha calificado');
  // Los demás clientes ven solo el promedio, y desde 3 calificaciones
  const N = await nueva('nadia'); await cuenta(N, 'Nadia', 'nadia@genefit.test'); await ver(N, 'Cuéntale a Génesis'); await N.evaluate(() => S.db.doc(BASE()).update({ ficha: { edad: 30, fecha: Date.now(), tiempo: '1 a 3 años', nivel: 'Intermedio', exp: ['Ninguna'], pat: ['Ninguna'], les: ['Ninguna'] } })); await ver(N, 'Entrena con Génesis');
  const otra = async (i, e) => { const id = '0x' + i; await fetch(`http://127.0.0.1:8080/v1/projects/genefit-1a52a/databases/(default)/documents/resenas?documentId=${id}`, { method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { alias: { stringValue: 'Prueba' }, estrellas: { integerValue: e }, asp: { mapValue: { fields: {} } }, comentario: { stringValue: 'secreto' }, fecha: { integerValue: 1 } } }) }); };
  await otra(1, 5); await otra(2, 4); await C.waitForFunction(() => S.resenas.length === 2); await N.waitForTimeout(800); igual('Promedio con 2', await N.getByText(/calificaciones/).count(), 0);
  await otra(3, 5); await ver(N, '3 calificaciones'); await ver(N, '4,7'); await foto(N, '4-cliente-nuevo'); igual('Cliente nuevo no lee las demás', await N.evaluate(() => S.db.collection('resenas').get().then(() => 'lee', e => e.code)), 'permission-denied');
  await C.evaluate(() => S.db.doc('resenas/0x3').delete()); await N.getByText('3 calificaciones').waitFor({ state: 'detached' });
  await C.evaluate(() => Promise.all([1, 2].map(i => S.db.doc('resenas/0x' + i).delete()))); await C.waitForFunction(() => S.resenas.length === 0);
  // Al eliminar a la clienta se borra también su calificación
  await boton.click(); await est('Calificación general', 5); await K.click('#rs-ok'); await C.waitForFunction(() => S.resenas.length === 1);
  await C.evaluate(async () => { abrirCliente(L); const x = document.createElement('button'); x.dataset.ok = 1; await eliminarCliente(L, x); });
  await C.waitForFunction(() => S.resenas.length === 0 && !S.clientes.some(c => c.id === L));
} catch (e) { mal.push('FALLÓ el recorrido: ' + e.message.split('\n').slice(0, 3).join(' | ')); let i = 0; for (const p of b.contexts().flatMap(c => c.pages())) await p.screenshot({ path: `${OUT}/calificacion-fallo-${i++}.png` }).catch(() => {}); }
console.log(mal.length ? 'PROBLEMAS (calificación):\n' + mal.join('\n') : 'Calificación OK');
await b.close(); process.exit(mal.length ? 1 : 0);
