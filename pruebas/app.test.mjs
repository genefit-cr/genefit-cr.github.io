// Prueba de punta a punta: la app real (copia conectada a los emuladores) con las reglas de seguridad.
// Se corre con:  bash pruebas/correr.sh
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const NM = new URL('./node_modules/firebase/', import.meta.url).pathname;
const CHROMIUM = process.env.CHROMIUM || undefined;
const OUT = process.argv[2] || new URL('./capturas', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

const b = await chromium.launch({ executablePath: CHROMIUM, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const problemas = [];
let paso = 0;
async function nueva(nombre) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, userAgent: process.env.IPHONE ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' : undefined, serviceWorkers: 'block' });
  await ctx.route(u => !u.href.startsWith('http://127.0.0.1:'), async r => {
    const u = r.request().url();
    if (u.startsWith('https://www.gstatic.com/firebasejs/')) return r.fulfill({ path: NM + u.split('/').pop(), contentType: 'text/javascript' });
    if (u.startsWith('http://localhost:8766/')) return r.continue();
    return r.abort(); // fuentes y fotos externas: no hacen falta para la prueba
  });
  const p = await ctx.newPage();
  if (nombre === 'cliente') { const cdp = await ctx.newCDPSession(p); await cdp.send('WebAuthn.enable'); await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } }); }
  p.on('pageerror', e => problemas.push(`[${nombre}] error JS: ${e.message}`));
  p.on('console', m => { const t = m.text(); if (/Content Security Policy|Refused to/.test(t)) problemas.push(`[${nombre}] CSP: ${t.slice(0, 200)}`); });
  await p.goto('http://localhost:8766/');
  return p;
}
const ver = async (p, texto, ms = 15000) => { try { await p.getByText(texto, { exact: false }).first().waitFor({ timeout: ms }); } catch (e) { await p.screenshot({ path: OUT + "/fallo.png" }); throw new Error("No apareció: " + texto + " | pantalla: " + (await p.innerText("body")).slice(0, 300).replace(/\n/g, " / ")); } };
async function foto(p, n) { await p.screenshot({ path: `${OUT}/e2e-${String(++paso).padStart(2, '0')}-${n}.png`, fullPage: !/usar-sesion|ajustar/.test(n) }); }
async function crearCuenta(p, nombre, mail, sexo) {
  await p.getByText('Soy nuevo: crear cuenta').click();
  await p.fill('#anom', nombre); await p.fill('#amail', mail);
  if (sexo) await p.getByRole('radio', { name: sexo }).click();
  await p.fill('#aclave', '12345678'); await p.click('#abtn');
  await ver(p, 'no sea solo números');
  await p.fill('#aclave', 'Pesas-2026!'); await p.click('#abtn');
}

try {
  // 1. Coach
  const C = await nueva('coach');
  await ver(C, 'Entrena');
  await foto(C, 'login');
  await crearCuenta(C, 'Gene', 'coach@genefit.test', 'Hombre');
  await ver(C, 'Configura Genefit');
  await C.getByText('Soy el coach').click();
  await ver(C, 'Mis clientes');
  await C.evaluate(() => irA('rutinas'));
  await C.getByText('Agregar Empuje, Tirón y Pierna de ejemplo').click();
  await ver(C, 'Pierna completa');

  await C.evaluate(() => irA('clientes'));

  // 2. Cliente
  const K = await nueva('cliente');
  await crearCuenta(K, 'Ana Pérez', 'ana@genefit.test', 'Mujer');
  // Al crear la cuenta llena su ficha; sin plan no se entrena, así que Génesis la autoriza
  await ver(C, '1 cliente nuevo');
  await ver(K, 'Cuéntale a Génesis');
  await C.waitForFunction(() => S.clientes.some(c => c.alias === 'Ana Pérez'));
  await C.evaluate(() => autorizar(S.clientes.find(c => c.alias === 'Ana Pérez').id, true));
  await K.fill('#f-edad', '30');
  for (const [f, v] of [['tiempo', '1 a 3 años'], ['nivel', 'Intermedio'], ['exp', 'Pesas o gimnasio'], ['pat', 'Ninguna'], ['les', 'Ninguna']]) await K.locator(`[data-f="${f}"][data-v="${v}"]`).click();
  await K.check('#f-acepto'); await K.click('#f-btn');
  await ver(K, 'Hola, Ana');
  await ver(K, 'Soy Génesis, tu entrenadora. Bienvenida');
  await foto(K, 'saludo');
  await K.getByRole('button', { name: '¡Vamos!' }).click();
  await ver(C, '1 cliente nuevo');
  // Entrar con huella
  await K.evaluate(() => scrollTo(0, 0));
  await foto(K, 'oferta-huella');
  await foto(C, 'aviso-nuevo');
  await K.getByRole('button', { name: 'Activar' }).click();
  await ver(K, 'La próxima vez entras con tu huella');
  await K.evaluate(() => sessionStorage.removeItem('gf-desbloq'));
  await K.reload();
  await ver(K, 'Confirma que eres tú');
  await foto(K, 'huella');
  await K.getByRole('button', { name: /Entrar con huella/ }).click();
  await ver(K, 'Hola, Ana');
  const temaAna = await K.evaluate(() => document.body.className);
  if (!/tema-f/.test(temaAna)) problemas.push('Ana (mujer) no quedó en rosa: ' + temaAna);
  const temaCoach = await C.evaluate(() => document.body.className);
  if (/tema-/.test(temaCoach)) problemas.push('El panel del coach tomó un color de cliente: ' + temaCoach);
  await ver(K, 'Génesis aún no te asigna rutina');

  // 3. Coach asigna
  await C.evaluate(() => irA('clientes'));
  await ver(C, 'Ana Pérez');
  await C.evaluate(() => { const p = S.plantillas.find(x => x.nombre === 'Empuje'); const c = S.clientes.find(x => x.alias === 'Ana Pérez'); abrirAsignar(p.id, c.id); });
  await C.getByText('Asignar a 1 cliente').click();
  await ver(C, 'asignada a 1 cliente');

  // 4. Cliente entrena y guarda
  await ver(K, 'Empuje');
  await K.getByRole('button', { name: 'Empezar' }).first().click();
  await ver(K, 'Agregar serie');
  // Ficha del ejercicio: video 3D si hay animación; si no, las fotos
  await K.evaluate(() => abrirFicha(S.ses.ejercicios[0].nombre));
  await ver(K, 'Cómo se hace');
  if (await K.locator('#v3d').count()) problemas.push('La ficha no debía mostrar el 3D');
  if (!(await K.locator('#ficha .foto video').count())) problemas.push('La ficha no muestra la animación 3D');
  await K.evaluate(() => abrirFicha('Abdominal 3/4'));
  if (await K.locator('#ficha .foto img').count() !== 2) problemas.push('Un ejercicio sin animación debe mostrar sus fotos');
  await K.evaluate(() => cerrarFicha());
  // Etapa 2: tipo de serie, RPE, superserie
  await K.evaluate(() => menuSerie(0, 0));
  await K.getByRole('radio', { name: 'Calentamiento' }).click();
  await K.getByRole('button', { name: '8,5' }).click();
  await K.getByRole('button', { name: 'Listo' }).click();
  const et = await K.evaluate(() => [etiqueta(S.ses.ejercicios[0].sets, 0), etiqueta(S.ses.ejercicios[0].sets, 1), S.ses.ejercicios[0].sets[0].rpe]);
  if (JSON.stringify(et) !== '["C","1",8.5]') problemas.push('Etiquetas de serie mal: ' + JSON.stringify(et));
  await K.evaluate(() => menuEj(0));
  await K.getByRole('button', { name: /Hacer superserie con/ }).click();
  await K.getByRole('button', { name: 'Listo' }).click();
  await ver(K, 'Superserie A');
  await K.evaluate(() => marcar(0, 1));
  const desc1 = await K.evaluate(() => S.ses.descFin);
  if (desc1) problemas.push('En superserie no debía arrancar el descanso');
  await K.evaluate(() => marcar(1, 0));
  const desc2 = await K.evaluate(() => S.ses.descFin > Date.now());
  if (!desc2) problemas.push('Al cerrar la vuelta de superserie debía arrancar el descanso');
  await K.evaluate(() => { marcar(0, 0); marcar(0, 2); });
  // Calculadora de discos (press de banca a 60 kg → 20 kg por lado) y calentamiento automático
  await K.evaluate(() => { cerrarHoja(); menuEj(0); });
  await K.getByRole('button', { name: 'Calculadora de discos' }).click();
  await ver(K, 'En cada lado');
  const lado = await K.locator('#sheet .tile b').first().innerText();
  if (lado.trim() !== '20 kg') problemas.push('Discos por lado: esperaba 20 kg y dio ' + lado);
  await foto(K, 'discos');
  await K.evaluate(() => { cerrarHoja(); menuEj(3); });
  await K.getByRole('button', { name: 'Agregar calentamiento' }).click();
  const cal = await K.evaluate(() => S.ses.ejercicios[3].sets.filter(x => x.t === 'w').map(x => x.kg));
  if (JSON.stringify(cal) !== '[8,12,16]') problemas.push('Calentamiento: esperaba [8,12,16] y dio ' + JSON.stringify(cal));
  // Ejercicio por tiempo: plancha de 1:15
  await K.evaluate(() => { const m = modoDe('Plancha'); S.ses.ejercicios.push({ k: uid(), nombre: 'Plancha', modo: m, desc: 60, sig: false, nota: '', sets: [{ ...serieNueva(m), ok: false, t: 'n' }] }); render(); const i = S.ses.ejercicios.length - 1; setSet(i, 0, 'min', 1); setSet(i, 0, 'segs', 15); marcar(i, 0); S.ses.descFin = 0; render(); });
  await ver(K, 'Min');
  await foto(K, 'sesion');
  await K.evaluate(() => abrirTerminar());
  await K.click('#btnGuardar');
  await ver(K, 'récord');
  await ver(K, '¡Buen entreno!');
  await K.waitForSelector('#resImg');
  await foto(K, 'compartir');
  const descarga = K.waitForEvent('download', { timeout: 10000 }).catch(() => null);
  await K.getByRole('button', { name: 'Guardar imagen' }).click();
  if (!(await descarga)) problemas.push('No se descargó la imagen del entreno');
  await K.evaluate(() => cerrarHoja());
  const plancha = await K.evaluate(() => S.hist[0]?.detalle?.find(e => e.nombre === 'Plancha'));
  if (!plancha || plancha.modo !== 'tiempo' || plancha.sets[0].seg !== 75) problemas.push('No se guardó la plancha por tiempo: ' + JSON.stringify(plancha));
  const guardado = await K.evaluate(() => S.hist[0]?.detalle?.[0]?.sets);
  if (!guardado || guardado[0].t !== 'w' || guardado[0].rpe !== 8.5) problemas.push('No se guardó tipo/RPE: ' + JSON.stringify(guardado));
  // Etapa 3: segundo entreno y estadísticas
  await K.evaluate(() => { S.acceso = { ...S.acceso, extra: Date.now() }; iniciar('asig', S.asig[0].id); });
  await ver(K, 'Agregar serie');
  const sg = await K.evaluate(() => [S.ses.ejercicios[0].sug?.accion, S.ses.ejercicios[0].sets[1].kg]);
  if (sg[0] !== 'sube' || sg[1] !== 62.5) problemas.push('Progresión automática: esperaba subir a 62,5 y dio ' + JSON.stringify(sg));
  await ver(K, 'Sube 2,5 kg');
  await foto(K, 'progresion');
  await K.evaluate(() => { S.ses.ejercicios[0].sets[0].kg = 65; marcar(0, 0); marcar(0, 1); S.ses.descFin = 0; abrirTerminar(); });
  await K.click('#btnGuardar');
  await K.waitForFunction(() => !S.ses && S.hist.length === 2, null, { timeout: 15000 });
  await K.evaluate(() => cerrarHoja());
  await K.evaluate(() => { S.progTab = 'resumen'; irA('progreso'); });
  await ver(K, 'Has levantado'); await ver(K, 'Músculos trabajados'); await ver(K, 'Pecho');
  await K.getByRole('button', { name: /entrenos?$/ }).first().click();
  await ver(K, 'Empuje ·');
  await foto(K, 'prog-resumen');
  await K.getByRole('tab', { name: 'Ejercicios' }).click();
  await K.getByRole('button', { name: /Press de banca/ }).first().click();
  await ver(K, 'El 1RM estimado es');
  const puntos = await K.locator('#gej .pt').count();
  if (puntos !== 2) problemas.push('La gráfica del ejercicio debía tener 2 puntos y tiene ' + puntos);
  await foto(K, 'prog-ejercicio');
  await K.evaluate(() => { S.vista = null; S.progTab = 'historial'; render(); });
  await K.locator('details.hrow summary').first().click();
  await ver(K, '65×8');
  await foto(K, 'prog-historial');
  // Editar un entreno guardado
  const idEd = await K.evaluate(() => S.hist[0].id);
  await K.locator('details.hrow[open]').getByRole('button', { name: 'Editar' }).click();
  await ver(K, 'Editando:');
  await K.evaluate(() => { setSet(0, 0, 'kg', 67.5); abrirTerminar(); });
  await K.fill('#fmin', '48');
  await K.click('#btnGuardar');
  await ver(K, 'Cambios guardados');
  await K.waitForFunction(id => { const h = S.hist.find(x => x.id === id); return h && h.min === 48 && h.detalle[0].sets[0].kg === 67.5; }, idEd, { timeout: 15000 });
  if (await K.evaluate(() => S.hist.length) !== 2) problemas.push('Editar no debía crear otro entreno');
  // Borrar un entreno (uno de prueba)
  await K.evaluate(() => { iniciar('libre'); const m = 'kg'; S.ses.ejercicios.push({ k: uid(), nombre: 'Curl con barra', modo: m, desc: 0, sig: false, nota: '', sets: [{ kg: 20, reps: 10, ok: true, t: 'n' }] }); abrirTerminar(); });
  await K.click('#btnGuardar');
  await K.waitForFunction(() => !S.ses && S.hist.length === 3, null, { timeout: 15000 });
  await K.evaluate(() => { cerrarHoja(); S.tab = 'progreso'; S.progTab = 'historial'; render(); });
  await K.locator('details.hrow summary').first().click();
  await K.evaluate(() => render());
  if (await K.locator('details.hrow[open]').count() !== 1) problemas.push('Al redibujar la pantalla se cerró el entreno abierto del historial');
  await K.locator('details.hrow[open]').getByRole('button', { name: 'Borrar' }).click();
  await K.locator('details.hrow[open]').getByRole('button', { name: 'Toca otra vez para borrar' }).click();
  await K.waitForFunction(() => S.hist.length === 2, null, { timeout: 15000 });
  await K.evaluate(() => { S.progTab = 'cuerpo'; render(); });
  // medidas privadas
  await K.evaluate(() => irA('progreso'));
  await K.fill('#m-peso', '72.5'); await K.getByText('Guardar medidas').click();
  await ver(K, 'Medidas guardadas');
  // mensaje
  await K.evaluate(() => irA('coach'));
  await K.fill('#msgIn', 'Hola coach, ya entrené'); await K.getByRole('button', { name: 'Enviar' }).click();
  await ver(K, 'Hola coach, ya entrené');

  // 5. Coach ve el entreno, el mensaje, y no ve las medidas privadas
  await C.evaluate(() => { const c = S.clientes.find(x => x.alias === 'Ana Pérez'); abrirCliente(c.id); });
  await ver(C, 'Últimos entrenamientos');
  await ver(C, 'Empuje');
  await C.getByRole('tab', { name: 'Cuerpo' }).click();
  await ver(C, 'no comparte sus medidas');
  // Evaluación con cinta: cresta ilíaca, estatura y sexo dan el % de grasa (RFM), desde los 20 años
  const cuentas = await C.evaluate(() => [grasaCinta('m', 30, 175, 90), grasaCinta('f', 30, 165, 85), grasaCinta('f', 19, 165, 85), grasaCinta(null, 30, 165, 85), grasaCinta('m', 30, null, 90), grasaCinta('m', 30, 1.75, 90)]);
  if (JSON.stringify(cuentas) !== JSON.stringify([25.1, 37.2, null, null, null, null])) problemas.push('Cálculo de grasa mal: ' + JSON.stringify(cuentas));
  await C.getByRole('button', { name: '+ Registrar' }).click();
  const sx = await C.locator('#ev-sx [aria-checked="true"]').innerText(); if (!/Mujer/.test(sx)) problemas.push('La evaluación no tomó el sexo del perfil: ' + sx);
  if (await C.inputValue('#ev-edad') !== '30') problemas.push('La evaluación no tomó la edad de la ficha');
  if (await C.locator('#ev-brazo, #ev-pierna, #ev-ci-triceps').count()) problemas.push('La evaluación pide medidas repetidas');
  await C.fill('#ev-peso', '62');
  for (const [k, v] of [['subescapular', '84'], ['biceps', '27.5'], ['cresta', '850'], ['abdominal', '82'], ['muslo', '54']]) await C.fill('#ev-ci-' + k, v);
  await ver(C, 'falta la estatura');
  await C.click('#ev-ok'); await ver(C, 'Revisa cresta ilíaca');
  await C.fill('#ev-ci-cresta', '85'); await C.fill('#ev-estatura', '165');
  await ver(C, 'Grasa estimada');
  if (await C.inputValue('#ev-grasa') !== '37.2') problemas.push('No se puso sola la grasa: ' + await C.inputValue('#ev-grasa'));
  await C.fill('#ev-grasa', '25'); await C.fill('#ev-ci-cresta', '86');
  if (await C.inputValue('#ev-grasa') !== '25') problemas.push('El cálculo borró la grasa escrita a mano');
  await C.fill('#ev-grasa', ''); await C.fill('#ev-ci-cresta', '85');
  if (await C.inputValue('#ev-grasa') !== '37.2') problemas.push('Al borrar la grasa a mano no volvió el cálculo');
  if (/pliegue/i.test(await C.innerText('body'))) problemas.push('El formulario dice «pliegues»');
  await C.waitForTimeout(3500); await foto(C, 'evaluacion-cinta');
  await C.click('#ev-ok'); await C.locator('#ev-ok').waitFor({ state: 'detached' });
  const card = (await C.locator('section.card', { hasText: 'Evaluaciones de' }).innerText()).replace(/\s+/g, ' ');
  if (/Pecho|Tríceps|Pierna|Brazo/.test(card) || !/Subescapular 84 cm Bíceps 27,5 cm Cresta ilíaca 85 cm Abdominal 82 cm Muslo anterior 54 cm Estatura 165 cm/.test(card) || /pliegue| mm/i.test(card)) problemas.push('Las medidas guardadas se ven mal: ' + card);
  await C.getByRole('button', { name: '+ Registrar' }).click();
  if (await C.inputValue('#ev-estatura') !== '165') problemas.push('No recordó la estatura');
  await C.evaluate(() => cerrarHoja());
  const viejo = await C.evaluate(() => [medidasEval({ brazo: 28, pierna: 50 }, { brazo: 27, pierna: 51 }), medidasEval({ brazo: 28, cinta: { triceps: 29, muslo: 54 } })].map(L => L.map(m => m.join('|')).join()).join(' / '));
  if (viejo !== 'Bíceps|28|cm|27,Muslo anterior|50|cm|51 / Tríceps|29|cm|,Bíceps|28|cm|,Muslo anterior|54|cm|') problemas.push('Se perdieron medidas de las evaluaciones viejas: ' + viejo);
  await foto(C, 'evaluacion-guardada');
  await C.getByRole('tab', { name: 'Resumen' }).click();
  await foto(C, 'detalle-cliente');
  await C.evaluate(() => { const c = S.clientes.find(x => x.alias === 'Ana Pérez'); abrirChat(c.id); });
  await ver(C, 'Hola coach, ya entrené');
  await C.fill('#msgIn', '¡Bien hecho!'); await C.getByRole('button', { name: 'Enviar' }).click();
  await ver(K, '¡Bien hecho!');

  // Etapa 4: el coach ve estadísticas, ajusta la rutina solo para Ana, duplica y comenta
  await C.evaluate(() => cerrarChat());
  await C.waitForFunction(() => S.clientes.find(x => x.alias === 'Ana Pérez')?.tend?.ses30 === 2, null, { timeout: 15000 });
  await C.evaluate(() => { S.filtro = 'progresan'; irA('clientes'); });
  await ver(C, 'récords de tus clientes en 30 días');
  await foto(C, 'coach-lista');
  await C.evaluate(() => { const c = S.clientes.find(x => x.alias === 'Ana Pérez'); abrirCliente(c.id); });
  await C.getByRole('tab', { name: 'Progreso' }).click();
  await ver(C, 'Entrenos en 30 días'); await ver(C, 'Series por músculo');
  await foto(C, 'coach-progreso');
  await C.getByRole('button', { name: /Press de banca/ }).first().click();
  await ver(C, 'El 1RM estimado es');
  await C.evaluate(() => cerrarEj());
  await C.getByRole('tab', { name: 'Resumen' }).click();
  await C.getByRole('button', { name: 'Ajustar' }).first().click();
  await ver(C, 'solo para este cliente');
  await C.fill('#e0kg', '62.5'); await C.getByText('Guardar rutina').click();
  await ver(C, 'Rutina ajustada');
  await K.waitForFunction(() => S.asig[0]?.ejercicios?.[0]?.kg === 62.5, null, { timeout: 15000 });
  const plantillaIgual = await C.evaluate(() => S.plantillas.find(p => p.nombre === 'Empuje').ejercicios[0].kg);
  if (plantillaIgual !== 60) problemas.push('Ajustar para un cliente cambió la plantilla: ' + plantillaIgual);
  const asigBien = await K.evaluate(() => { const a = S.asig[0]; return !!a.plantilla && Array.isArray(a.dias); });
  if (!asigBien) problemas.push('Ajustar borró los días o la plantilla de la asignación');
  await C.locator('details.hrow summary').first().click();
  await C.getByRole('button', { name: /Comentar este entreno/ }).click();
  const pre = await C.inputValue('#msgIn');
  if (!/^Sobre tu entreno «Empuje»/.test(pre)) problemas.push('El comentario no se prellenó: ' + pre);
  await C.evaluate(() => { cerrarChat(); irA('rutinas'); });
  await C.getByRole('button', { name: 'Duplicar' }).first().click();
  await ver(C, '(copia)');
  const t = await C.evaluate(() => tendencias([1, 2, 3, 4, 5].map(i => ({ fecha: Date.now() - i * DIA, prs: [], detalle: [{ nombre: 'Sentadilla', sets: [{ kg: i > 3 ? 100 : 95, reps: 5 }] }] }))));
  if (JSON.stringify(t.estanc) !== '["Sentadilla"]') problemas.push('No detectó estancamiento: ' + JSON.stringify(t));
  await C.evaluate(() => { const c = S.clientes.find(x => x.alias === 'Ana Pérez'); abrirCliente(c.id); });

  // Únicas: mapa de dolor
  await K.evaluate(() => { irA('hoy'); });
  await K.getByRole('button', { name: /¿Te duele algo\?/ }).click();
  await ver(K, '¿Dónde te duele?');
  await K.getByRole('button', { name: /^hombros/i }).click();
  await K.getByRole('button', { name: /^hombros/i }).click();
  await K.fill('#dnota', 'Molestia al empujar');
  await foto(K, 'dolor-mapa');
  await K.getByRole('button', { name: 'Guardar' }).click();
  await ver(K, 'hombros (moderado)');
  await ver(K, 'cargan zonas que debes cuidar');
  await K.evaluate(() => { S.acceso = { ...S.acceso, extra: Date.now() }; iniciar('asig', S.asig[0].id); });
  await ver(K, 'donde te duele.');
  await foto(K, 'dolor-sesion');
  const iAviso = await K.evaluate(() => S.ses.ejercicios.findIndex(e => enRiesgo(e.nombre).length));
  await K.evaluate(i => verAlternativas(i), iAviso);
  await K.locator('#sheet .pick').first().click();
  const sigue = await K.evaluate(i => enRiesgo(S.ses.ejercicios[i].nombre).length, iAviso);
  if (sigue) problemas.push('La alternativa también carga la zona con dolor');
  await K.evaluate(() => { S.ses = null; guardarSes(); S.vista = null; render(); });
  await C.evaluate(() => { const c = S.clientes.find(x => x.alias === 'Ana Pérez'); abrirCliente(c.id); });
  await ver(C, 'Reporta dolor');
  await ver(C, 'Molestia al empujar');

  // Únicas: retos
  await C.evaluate(() => { cerrarCliente(); irA('clientes'); });
  await C.getByRole('button', { name: '+ Nuevo reto' }).click();
  await C.fill('#rt-t', 'Noviembre sin fallar');
  await C.getByRole('button', { name: 'Crear reto' }).click();
  await ver(C, 'Reto creado');
  await K.evaluate(() => irA('hoy'));
  await ver(K, 'Noviembre sin fallar');
  await K.getByRole('button', { name: 'Unirme' }).click();
  await ver(K, 'Ana Pérez (tú)');
  await foto(K, 'reto-ranking');
  await K.evaluate(() => cerrarHoja());
  await C.getByRole('button', { name: 'Ranking' }).first().click();
  await ver(C, 'Ana Pérez');
  await C.evaluate(() => cerrarHoja());

  // Sesiones: el coach pone SINPE y precio; la clienta compra y adjunta comprobante; el coach confirma y descuenta
  const png = { name: 'comprobante.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') };
  await C.evaluate(() => irA('pagos'));
  await C.fill('#sp-tel', '8888-1234'); await C.fill('#sp-tit', 'Gene Fit');
  await C.getByRole('button', { name: 'Guardar datos de cobro' }).click();
  await ver(C, 'Datos de cobro guardados');
  await K.evaluate(() => irA('coach')); // autorizada y sin sesiones: la compra está en Coach
  await ver(K, 'Tus sesiones con Génesis');
  await K.getByRole('button', { name: 'Comprar sesiones' }).click();
  await K.fill('#cp-c', '25'); await K.locator('#cp-c').blur(); await K.waitForTimeout(100);
  if (await K.evaluate(() => S.compra.c) !== 20) problemas.push('El máximo debía ser 20 sesiones');
  await K.fill('#cp-c', '0'); await K.locator('#cp-c').blur(); await K.waitForTimeout(100);
  if (await K.evaluate(() => S.compra.c) !== 1) problemas.push('El mínimo debía ser 1 sesiones');
  await K.getByRole('button', { name: '12', exact: true }).click();
  await ver(K, '12 sesiones · ₡144'); await ver(K, '8888-1234');
  await K.fill('#cp-ref', '2026102299887766');
  await K.setInputFiles('#cp-img', png);
  await ver(K, 'Comprobante listo');
  await foto(K, 'comprar-sesiones');
  await K.getByRole('button', { name: 'Comprar 12 sesiones' }).click();
  await ver(K, '12 sesiones · Pago por confirmar por Génesis');
  if (await K.getByRole('button', { name: 'Empezar sesión con Génesis' }).count()) problemas.push('No debía poder pedir sesión antes de la confirmación');
  await foto(K, 'compra-pendiente');
  // Génesis acepta el pago
  await C.evaluate(() => { const c = S.clientes.find(x => x.alias === 'Ana Pérez'); window.__ana = c.id; abrirCliente(c.id); });
  await ver(C, 'Compra por confirmar');
  await C.getByRole('button', { name: 'Ver comprobante' }).click();
  await ver(C, '2026102299887766');
  await foto(C, 'revisar-comprobante');
  await C.evaluate(() => cerrarHoja());
  await foto(C, 'compra-por-confirmar');
  for (const d of await C.evaluate(() => NOMDIA)) if (await C.getByRole('button', { name: d, exact: true }).getAttribute('aria-pressed') !== 'true') await C.getByRole('button', { name: d, exact: true }).click();
  await C.getByRole('button', { name: 'Aceptar pago' }).click();
  await ver(C, 'Pago confirmado: 12 sesiones activas');
  await ver(K, 'de 12 te quedan');
  // Solo Génesis descuenta: la marca desde su panel, y se descuenta una vez
  if (await K.getByRole('button', { name: 'Usé una sesión' }).count()) problemas.push('El cliente todavía puede descontar sesiones');
  await C.getByRole('button', { name: 'Marcar sesión' }).click();
  await C.fill('#ms-r', 'Pierna y glúteo'); await C.fill('#ms-n', 'Pierna');
  await foto(C, 'usar-sesion');
  await C.getByRole('button', { name: 'Descontar 1 sesión' }).click();
  await ver(C, 'Sesión marcada. Le quedan 11.');
  await K.waitForFunction(() => sesDe(S.perfil, S.acceso).rest === 11, null, { timeout: 15000 });
  await K.locator('details', { hasText: 'Mis compras' }).locator('summary').click();
  await ver(K, 'Pago confirmado por Génesis ✓');
  await K.locator('details', { hasText: 'Ver mis sesiones' }).locator('summary').click();
  await ver(K, 'Rutina: Pierna y glúteo');
  await foto(K, 'sesiones-cliente');
  // El cliente no puede activarse sesiones solo
  const truco = await K.evaluate(() => S.db.doc('acceso/' + S.me).set({ sesAprob: { x: { c: 99, t: 1 } } }, { merge: true }).then(() => 'pasó', e => e.code));
  if (truco !== 'permission-denied') problemas.push('El cliente pudo aprobarse sesiones: ' + truco);
  await ver(C, 'de 12 restantes');
  await C.locator('details', { hasText: 'Sesiones usadas' }).locator('summary').click();
  await ver(C, 'Rutina: Pierna y glúteo');
  await C.locator('details', { hasText: 'Compras (' }).locator('summary').click();
  await ver(C, 'SINPE Móvil');
  await foto(C, 'sesiones-coach');
  // El cliente NO puede borrar una sesión usada; Génesis la anula y la restaura
  if (await K.locator('[aria-label^="Borrar la sesión"]').count()) problemas.push('El cliente todavía ve la ✕ para borrar sesiones');
  const borra = await K.evaluate(() => S.db.doc('acceso/' + S.me).update({ sesLog: [] }).then(() => 'pasó', e => e.code));
  if (borra !== 'permission-denied') problemas.push('El cliente pudo borrar sesiones usadas: ' + borra);
  await C.getByRole('button', { name: 'Anular', exact: true }).click();
  await C.getByRole('button', { name: '¿Seguro? Toca otra vez' }).click();
  await ver(C, 'Sesión anulada');
  await K.waitForFunction(() => sesDe(S.perfil, S.acceso).rest === 12, null, { timeout: 15000 });
  await K.waitForFunction(() => (S.perfil?.ultMsg?.texto || '').includes('Anulé tu sesión'), null, { timeout: 15000 });
  await C.locator('details', { hasText: 'Sesiones usadas' }).locator('summary').click().catch(() => {});
  await ver(C, 'Anulada por Génesis');
  await foto(C, 'sesion-anulada');
  await C.getByRole('button', { name: 'Restaurar', exact: true }).click();
  await ver(C, 'Sesión restaurada');
  await K.waitForFunction(() => sesDe(S.perfil, S.acceso).rest === 11, null, { timeout: 15000 });
  const est = await K.evaluate(() => S.comp[0]?.estado);
  if (est !== 'aprobado') problemas.push('El comprobante no quedó confirmado: ' + est);
  // Lo que el coach había anotado antes (versión anterior) cuenta como confirmado
  await C.evaluate(() => S.db.doc('acceso/' + window.__ana).set({ sesCompradas: 5, sesLog: firebase.firestore.FieldValue.arrayUnion({ id: 'x1', t: 1760000000000 }) }, { merge: true }));
  await K.waitForFunction(() => { const s = sesDe(S.perfil, S.acceso); return s.comp === 17 && s.rest === 15; }, null, { timeout: 15000 });
  // Génesis ajusta la compra de 12 a 10 (solo le pagaron 10) y luego la anula
  await C.evaluate(() => { cerrarHoja(); abrirCliente(window.__ana); });
  await C.getByRole('button', { name: 'Ajustar o anular compras' }).click();
  await ver(C, 'Ajustar sesiones');
  await C.fill('#aj-0', '10');
  await foto(C, 'ajustar-sesiones');
  await C.getByRole('button', { name: 'Guardar', exact: true }).click();
  await ver(C, 'Listo: esa compra ahora vale 10');
  await K.waitForFunction(() => { const s = sesDe(S.perfil, S.acceso); return s.comp === 15 && s.rest === 13; }, null, { timeout: 15000 });
  await K.waitForFunction(() => (S.perfil?.ultMsg?.texto || '').includes('ahora son 10 sesiones'), null, { timeout: 15000 });
  await K.waitForFunction(() => document.body.innerHTML.includes('Ajustada por Génesis (se pidieron 12)'), null, { timeout: 15000 });
  await C.getByRole('button', { name: 'Ajustar o anular compras' }).click();
  const anular = C.getByRole('button', { name: 'Anular esta compra' });
  await anular.click(); await C.getByRole('button', { name: 'Toca otra vez para anularla' }).click();
  await ver(C, 'Compra anulada');
  await K.waitForFunction(() => { const s = sesDe(S.perfil, S.acceso); return s.comp === 5 && s.rest === 3; }, null, { timeout: 15000 });

  // Eliminar y reactivar a un cliente (sin mensualidad)
  await C.evaluate(() => { cerrarHoja(); abrirCliente(window.__ana); });
  await C.getByRole('button', { name: 'Eliminar a Ana Pérez' }).click();
  await C.getByRole('button', { name: /Toca otra vez para eliminar/ }).click();
  await ver(C, 'fue eliminado');
  await ver(K, 'Tu cuenta está desactivada');
  await C.evaluate(() => irA('pagos'));
  await ver(C, 'Eliminados');
  await C.getByRole('button', { name: 'Reactivar' }).click();
  await C.waitForFunction(() => { const a = accesoDe(window.__ana); return a && !a.bloqueado; }, null, { timeout: 15000 });
  await ver(K, 'Cuéntale a Génesis'); // vuelve sin datos: llena su ficha otra vez
  await C.evaluate(() => { S.filtro = 'todos'; irA('clientes'); });
  await ver(C, 'Ana Pérez');

  // 7. Salir borra los datos del teléfono
  await K.evaluate(() => iniciar('libre'));
  await K.evaluate(() => { salir(); salir(); });
  await ver(K, 'Entrena');
  const resto = await K.evaluate(async () => ({ ses: localStorage.getItem('hierro2-sesion'), dbs: (await indexedDB.databases()).map(d => d.name) }));
  console.log('Después de salir:', JSON.stringify(resto));
  if (resto.ses) problemas.push('Quedó el entreno en curso guardado tras salir');
  if (resto.dbs.some(n => /firestore/.test(n) && /main/.test(n))) problemas.push('Quedó la copia de Firestore tras salir: ' + resto.dbs.join(','));
  await foto(K, 'tras-salir');
  // Olvidé mi clave: correo enviado, aviso de spam y WhatsApp de Génesis
  await K.getByRole('button', { name: 'Olvidé mi clave' }).click();
  await K.fill('#amail', 'ana@genefit.test'); await K.click('#abtn');
  await ver(K, 'Revisa tu correo'); await ver(K, 'spam');
  const wa = await K.getByRole('link', { name: /WhatsApp/ }).getAttribute('href');
  if (!/^https:\/\/wa\.me\/50660252568\?text=.*ana%40genefit\.test/.test(wa)) problemas.push('Enlace de WhatsApp mal: ' + wa);
  await foto(K, 'olvido-clave');
  console.log('Flujo completo OK');
} catch (e) {
  for (const pg of b.contexts().flatMap(c => c.pages())) await pg.screenshot({ path: OUT + '/fallo-' + Math.random().toString(36).slice(2, 6) + '.png' }).catch(() => {});
  problemas.push('FALLÓ el flujo: ' + e.message.split('\n').slice(0, 3).join(' | '));
}
console.log(problemas.length ? 'PROBLEMAS:\n' + problemas.join('\n') : 'Sin problemas');
await b.close();
process.exit(problemas.length ? 1 : 0);
