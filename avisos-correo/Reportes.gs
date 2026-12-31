/* Evaluación del mes en PDF. Va en el mismo proyecto que Codigo.gs, Recordatorios.gs y ReportePDF.gs, y sale con el mismo activador (recordar lo llama).
   El mes de cada cliente se cuenta desde que se confirmó su pago; la app manda el resumen y las fechas cuando cambian (tipo «mes»).
   De medidas solo llegan las que tomó la coach. Al enviarse el correo, el resumen de ese mes se borra de aquí.
   Al cumplirse el mes, desde las 8 a. m., le llega a cada quien una sola vez. Quien no entrenó ese mes no recibe correo. */
const MAX_REPORTES = 40; // correos al día; los que no quepan salen al día siguiente
const APARTADOS = 50; // correos de Gmail que se dejan libres para los avisos y recordatorios del día
const DIA_MS = 864e5;
const COLOR = { m: '#529FFF', f: '#FF6699' };

/* ---------- La app manda el resumen del mes ---------- */
function resumir(d) {
  if (typeof d.sesion !== 'string' || d.sesion.length > 4000) return;
  const yo = uidDe(d.sesion), cid = typeof d.cid === 'string' ? d.cid : yo;
  if (!/^[\w-]{1,128}$/.test(yo) || !/^[\w-]{1,128}$/.test(cid)) return;
  const P = PropertiesService.getScriptProperties(), k = 'M_' + cid;
  if (cid !== yo) { // la coach solo puede borrar a quien eliminó
    const a = leer('acceso/' + cid, d.sesion);
    if (a && a.eliminado && a.eliminado.booleanValue) { P.deleteProperty(k); P.deleteProperty('R_' + cid); }
    return;
  }
  const c = leer('clientes/' + yo, d.sesion), correo = datosDe(d.sesion).email;
  if (!c || typeof correo !== 'string' || correo.length > 200) return;
  const candado = LockService.getScriptLock(); candado.waitLock(10000);
  try {
    const viejo = P.getProperty(k), r = JSON.parse(viejo || '{}');
    if (!viejo && P.getKeys().length > MAX_ANOTADOS) return;
    r.e = correo; r.n = limpio(c.alias && c.alias.stringValue).split(' ')[0]; r.s = (c.sexo && c.sexo.stringValue) || ''; r.off = d.off === true;
    const m = Object.assign({}, r.m); (Array.isArray(d.meses) ? d.meses : []).slice(0, 2).forEach(x => { if (x && x.a > (r.ult || 0) && x.b - x.a > 0 && x.b - x.a < 40 * DIA_MS) m[+x.a] = mesLimpio(x); });
    r.m = {}; Object.keys(m).sort((x, y) => x - y).slice(-2).forEach(x => r.m[x] = m[x]);
    P.setProperty(k, JSON.stringify(r));
  } finally { candado.releaseLock(); }
}

// Solo números y textos cortos, sin signos de enlace ni de código.
function mesLimpio(x) {
  const n = (v, max, min) => Math.min(max, Math.max(min || 0, Math.round((+v || 0) * 10) / 10)), t = (v, largo = 60) => String(v || '').replace(/[^\p{L}\p{N}'’(),.:% -]/gu, ' ').replace(/[.:](?=\S)/g, ' ').replace(/\s+/g, ' ').trim().slice(0, largo);
  const L = (v, max) => (Array.isArray(v) ? v : []).slice(0, max), F = (v, max) => L(v, max).filter(Array.isArray), kg = v => n(v, 1e7);
  return { b: +x.b, rango: t(x.rango, 70), mes: n(x.mes, 999), n: n(x.n, 200), min: n(x.min, 60000), kg: kg(x.kg), pr: n(x.pr, 999), sem: n(x.sem, 4), pn: n(x.pn, 200), pmin: n(x.pmin, 60000), pkg: kg(x.pkg),
    semanas: F(x.semanas, 4).map(e => [n(e[0], 99), kg(e[1])]), sube: F(x.sube, 8).map(e => [t(e[0]), n(e[1], 2000), n(e[2], 2000)]), mus: F(x.mus, 12).filter(e => e[0]).map(e => [t(e[0], 20) || 'otro', n(e[1], 9999)]),
    med: L(x.med, 4).map(v => t(v)).filter(Boolean), ev: F(x.ev, 3).map(e => [t(e[0]), t(e[1], 220), n(e[2], 3)]), logros: L(x.logros, 4).map(v => t(v, 110)), sug: F(x.sug, 5).map(e => [t(e[0], 80), t(e[1], 240)]), cierre: t(x.cierre, 120),
    cu: F(x.cu, 6).map(e => [t(e[0], 20), e[1] === '%' ? '%' : t(e[1], 3), e[2] == null ? null : n(e[2], 500), n(e[3], 500)]), cuF: [0, 1].map(i => t(L(x.cuF, 2)[i], 12)), meta: Array.isArray(x.meta) ? [t(x.meta[0]), n(x.meta[1], 100)] : null };
}

/* ---------- Al cumplirse el mes de cada quien ---------- */
function reportes() {
  const ahora = Date.now(); if (new Date(ahora + CR).getUTCHours() < 8) return;
  const candado = LockService.getScriptLock(); candado.waitLock(20000);
  try {
    const P = PropertiesService.getScriptProperties(), T = P.getProperties();
    for (const k of Object.keys(T).filter(x => x.startsWith('M_'))) {
      try {
        const r = JSON.parse(T[k]); if (r.off || !r.e || ahora - (r.env || 0) < 20 * DIA_MS) continue; // nunca dos en menos de 20 días
        const a = Object.keys(r.m || {}).filter(a => r.m[a].n && r.m[a].b <= ahora && ahora - r.m[a].b < 10 * DIA_MS && +a > (r.ult || 0)).sort((x, y) => y - x)[0]; if (!a) continue;
        if (MailApp.getRemainingDailyQuota() <= APARTADOS || !hayCupo('CUPO_MES', MAX_REPORTES)) return;
        MailApp.sendEmail(reporteDe(r, r.m[a])); r.ult = +a; r.env = ahora; delete r.m[a]; P.setProperty(k, JSON.stringify(r));
      } catch (err) { console.warn(String(err)); }
    }
  } finally { candado.releaseLock(); }
}

function reporteDe(r, x) {
  const ac = COLOR[r.s] || '#CBF23F', miles = v => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ' '), num = x.n === 1 ? '' : 's', mas = x.pn && x.n > x.pn ? (x.n - x.pn) + ' más que el mes anterior' : '';
  const f = "font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif;", gris = 'color:#AEB5BF;', bl = 'color:#F2F3F0;', fila = (est, h) => '<tr><td style="' + f + est + '">' + h + '</td></tr>';
  const html = '<!DOCTYPE html><html lang="es"><head><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="dark"></head><body style="margin:0;background:#0E1013"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#0E1013" style="background:#0E1013"><tr><td align="center" style="padding:24px 16px">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px">' +
    fila(bl + 'font-size:16px;font-weight:700', '<img src="https://genefit-cr.github.io/icons/icon-192.png" width="32" height="32" alt="" style="border-radius:8px;vertical-align:middle;margin-right:10px">Genefit') +
    fila('padding:26px 0 0;' + gris + 'font-size:16px', '¡Hola, ' + r.n + '! Cumpliste otro mes en Genefit.') +
    fila('padding:6px 0 0;color:' + ac + ';font-size:52px;line-height:1.1;font-weight:800', x.n + ' <span style="font-size:26px">entreno' + num + '</span>') + (mas ? fila('padding:2px 0 0;color:#5FE08A;font-size:16px;font-weight:700', mas) : '') +
    fila('padding:20px 0 0;' + bl + 'font-size:17px;line-height:1.55', x.logros.map(l => '<div style="padding:0 0 6px 26px;text-indent:-26px"><span style="color:' + ac + ';font-weight:700">✓</span>&nbsp; ' + l + '</div>').join('')) +
    fila('padding:20px 0 0;' + bl + 'font-size:17px;line-height:1.5', '<b>Tu evaluación completa va en el PDF adjunto,</b> con tu avance y sugerencias para el próximo mes.<br><span style="' + gris + 'display:block;padding-top:10px">Gene, tu entrenadora</span>') +
    fila('padding:24px 0 0', '<a href="https://genefit-cr.github.io" style="display:block;background:' + ac + ';color:#0E0F12;text-decoration:none;text-align:center;border-radius:14px;padding:16px;font-size:17px;font-weight:700">Abrir Genefit</a>') +
    fila('padding:24px 0 0;color:#8C939E;font-size:13px;line-height:1.5', 'Para no recibir este reporte, entra a Genefit, toca tu inicial arriba a la derecha y apágalo.') + '</table></td></tr></table></body></html>';
  const body = '¡Hola, ' + r.n + '! Cumpliste otro mes en Genefit: ' + x.n + ' entreno' + num + (mas ? ', ' + mas : '') + '.\n\n' + x.logros.join('\n') + '\n\nTu evaluación completa va en el PDF adjunto, con tu avance y sugerencias para el próximo mes.\n\nGene, tu entrenadora\n\nAbrir Genefit: https://genefit-cr.github.io\n\nPara no recibir este reporte, entra a Genefit, toca tu inicial arriba a la derecha y apágalo.';
  const bytes = PDFMES.crear(Object.assign({ nom: r.n, s: r.s }, x)).map(b => b > 127 ? b - 256 : b);
  return { to: r.e, name: 'Genefit', subject: r.n + ', tu evaluación del mes: ' + x.n + ' entreno' + num, body: body, htmlBody: html, attachments: [Utilities.newBlob(bytes, 'application/pdf', 'Evaluación mensual de ' + r.n + '.pdf')] };
}

// Manda una evaluación de muestra, con datos inventados, a DESTINOS. Desde el editor: Ejecutar → probarReporte.
function probarReporte() {
  MailApp.sendEmail(reporteDe({ n: 'Hacziel', s: 'm', e: PropertiesService.getScriptProperties().getProperty('DESTINOS') }, EJEMPLO_MES));
}
const EJEMPLO_MES = {rango:'1 de diciembre al 31 de diciembre de 2026',mes:3,prueba:true,n:14,min:640,kg:48250,pr:6,pn:11,pmin:495,pkg:39800,sem:4,semanas:[[3,9800],[4,13100],[3,11200],[4,14150]],
logros:['Entrenaste 3 veces más que el mes anterior.','No fallaste ni una semana.','Moviste 48 250 kg: como levantar unos 40 carros.','Subiste de 50 a 60 kg en Sentadilla con barra.'],
ev:[['Constancia','Entrenaste 4 de las 4 semanas, 14 veces en total. Fueron 3 más que el mes anterior.',3],['Fuerza','Subiste el peso en 5 ejercicios y rompiste 6 récords personales.',3],['Equilibrio muscular','Lo que más trabajaste: cuádriceps, pecho y glúteos. Lo que menos: femorales.',2]],
sube:[['Sentadilla con barra',50,60],['Press de banca',40,45],['Remo con barra',35,40],['Hip thrust con barra',70,77.5],['Curl con barra',20,22.5]],
mus:[['cuádriceps',42],['pecho',36],['glúteos',34],['espalda media',28],['tríceps',25],['hombros',22],['dorsales',20],['bíceps',16],['abdomen',9],['femorales',4]],
cu:[['Peso','kg',82,80.4],['Grasa','%',24.5,23.2],['Cintura','cm',92,89.5],['Bíceps','cm',34,34.8],['Muslo','cm',56,56]],cuF:['28 nov','28 dic'],med:['25 entrenos','8 semanas seguidas'],meta:['Entrenar 3 veces por semana',75],
sug:[['Tu próxima meta','14 entrenos es un gran ritmo. Mantenlo y deja al menos un día de descanso por semana.'],['Dale más espacio a femorales','Fue lo que menos entrenaste. Pregúntale a Gene si te convienen ejercicios como curl femoral o peso muerto rumano.'],['Cuida lo que ya ganaste','Subiste 10 kg en Sentadilla con barra. Afianza la técnica con ese peso antes de volver a subir.'],['Recupérate bien','Dormir bien y tomar agua durante el día ayuda a que el esfuerzo del gimnasio dé resultados.']],
cierre:'Entrenaste más que el mes anterior. Así se construye el progreso.'};
