/* Reporte del mes. Va en el mismo proyecto que Codigo.gs y Recordatorios.gs, y sale con el mismo activador (recordar lo llama).
   El mes de cada cliente se cuenta desde que se confirmó su pago; la app manda el resumen y las fechas cuando cambian (tipo «mes»).
   Solo números, ejercicios, medallas y frases. Nunca el peso ni las medidas.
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
    const m = Object.assign({}, r.m); (Array.isArray(d.meses) ? d.meses : []).slice(0, 2).forEach(x => { if (x && x.a > 0 && x.b - x.a > 0 && x.b - x.a < 40 * DIA_MS) m[+x.a] = mesLimpio(x); });
    r.m = {}; Object.keys(m).sort((x, y) => x - y).slice(-2).forEach(x => r.m[x] = m[x]);
    P.setProperty(k, JSON.stringify(r));
  } finally { candado.releaseLock(); }
}

// El correo solo lleva números y textos cortos sin signos de enlace ni de código.
function mesLimpio(x) {
  const n = (v, max) => Math.min(max, Math.max(0, Math.round((+v || 0) * 10) / 10)), t = (v, largo = 60) => String(v || '').replace(/[^\p{L}\p{N}'’(),.: -]/gu, ' ').replace(/[.:](?=\S)/g, ' ').replace(/\s+/g, ' ').trim().slice(0, largo);
  const L = v => (Array.isArray(v) ? v : []).slice(0, 3);
  return { b: +x.b, n: n(x.n, 200), min: n(x.min, 60000), kg: n(x.kg, 1e7), pr: n(x.pr, 999), sem: n(x.sem, 4), pn: n(x.pn, 200), sube: L(x.sube).filter(Array.isArray).map(e => [t(e[0]), n(e[1], 2000), n(e[2], 2000)]), med: L(x.med).map(v => t(v)).filter(Boolean),
    ev: (Array.isArray(x.ev) ? x.ev : []).slice(0, 4).filter(Array.isArray).map(e => [t(e[0]), t(e[1], 220)]), fin: t(x.cierre, 120), ef: x.ef === true, meta: Array.isArray(x.meta) ? [t(x.meta[0]), n(x.meta[1], 100)] : null };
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
        MailApp.sendEmail(reporteDe(r, r.m[a])); r.ult = +a; r.env = ahora; P.setProperty(k, JSON.stringify(r));
      } catch (err) { console.warn(String(err)); }
    }
  } finally { candado.releaseLock(); }
}

const miles = v => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const coma = v => String(v).replace('.', ',');
function reporteDe(r, x) {
  const ac = COLOR[r.s] || '#CBF23F', num = v => v === 1 ? '' : 's', mas = x.pn && x.n > x.pn ? (x.n - x.pn) + ' más que el mes anterior' : '';
  const datos = [[miles(x.min), 'minutos entrenando'], [miles(x.kg) + ' kg', 'levantados en total'], [x.sem, 'semana' + num(x.sem) + ' con entreno'], [x.pr, 'récord' + num(x.pr) + ' personal' + (x.pr === 1 ? '' : 'es')]].filter(d => d[0] !== 0 && d[0] !== '0' && d[0] !== '0 kg');
  const f = "font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif;", gris = 'color:#AEB5BF;', bl = 'color:#F2F3F0;';
  const caja = (t, h) => '<tr><td style="padding:22px 0 8px;' + f + bl + 'font-size:18px;font-weight:700">' + t + '</td></tr><tr><td style="background:#191C21;border-radius:16px;padding:6px 18px">' + h + '</td></tr>';
  const fila = (a, b) => '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding:12px 8px 12px 0;' + f + bl + 'font-size:16px;line-height:1.35">' + a + '</td><td align="right" style="padding:12px 0;' + f + 'font-size:16px;font-weight:700;white-space:nowrap;' + bl + '">' + b + '</td></tr></table>';
  let celdas = ''; for (let j = 0; j < datos.length; j += 2) celdas += '<tr>' + datos.slice(j, j + 2).map(d => '<td width="50%" valign="top" style="padding:12px 0;' + f + gris + 'font-size:14px;line-height:1.35"><b style="' + bl + 'font-size:24px;line-height:1.25;display:block">' + d[0] + '</b>' + d[1] + '</td>').join('') + '</tr>';
  const html = '<!DOCTYPE html><html lang="es"><head><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="dark"></head><body style="margin:0;background:#0E1013"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#0E1013" style="background:#0E1013"><tr><td align="center" style="padding:24px 16px">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px">' +
    '<tr><td style="' + f + bl + 'font-size:16px;font-weight:700"><img src="https://genefit-cr.github.io/icons/icon-192.png" width="32" height="32" alt="" style="border-radius:8px;vertical-align:middle;margin-right:10px">Genefit</td></tr>' +
    '<tr><td style="padding:26px 0 0;' + f + gris + 'font-size:16px">¡Hola, ' + r.n + '! Cumpliste otro mes en Genefit.</td></tr>' +
    '<tr><td style="padding:6px 0 0;' + f + 'color:' + ac + ';font-size:52px;line-height:1.1;font-weight:800">' + x.n + ' <span style="font-size:26px">entreno' + num(x.n) + '</span></td></tr>' + (mas ? '<tr><td style="padding:2px 0 0;' + f + 'color:#5FE08A;font-size:16px;font-weight:700">' + mas + '</td></tr>' : '') +
    '<tr><td style="padding:12px 0 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">' + celdas + '</table></td></tr>' +
    (x.ev.length ? caja('Tu evaluación', x.ev.map(e => '<div style="padding:12px 0;' + f + gris + 'font-size:15px;line-height:1.5"><b style="' + bl + 'font-size:16px;display:block">' + e[0] + '</b>' + e[1] + '</div>').join('')) : '') +
    (x.sube.length ? caja('Donde más subiste', x.sube.map(e => fila(e[0] + '<br><span style="' + gris + 'font-size:14px">de ' + coma(e[1]) + ' a ' + coma(e[2]) + ' kg</span>', '<span style="color:#5FE08A">+' + coma(Math.round((e[2] - e[1]) * 10) / 10) + ' kg</span>')).join('')) : '') +
    (x.med.length ? caja('Medallas que ganaste', x.med.map(m => fila(m, '')).join('')) : '') +
    (x.meta ? caja('Tu meta', fila(x.meta[0], '<span style="color:' + ac + '">' + Math.floor(x.meta[1]) + ' %</span>')) : '') +
    '<tr><td style="padding:26px 0 0;' + f + bl + 'font-size:17px;line-height:1.5">' + x.fin + (x.ef ? '<br><span style="' + gris + 'font-size:15px">Este mes también te medí. Tus medidas están en Genefit, no por correo.</span>' : '') + '<br><span style="' + gris + 'display:block;padding-top:8px">Gene, tu entrenadora</span></td></tr>' +
    '<tr><td style="padding:24px 0 0"><a href="https://genefit-cr.github.io" style="display:block;background:' + ac + ';color:#0E0F12;text-decoration:none;text-align:center;border-radius:14px;padding:16px;' + f + 'font-size:17px;font-weight:700">Ver mi progreso</a></td></tr>' +
    '<tr><td style="padding:24px 0 0;' + f + 'color:#8C939E;font-size:13px;line-height:1.5">Para no recibir este reporte, entra a Genefit, toca tu inicial arriba a la derecha y apágalo.</td></tr></table></td></tr></table></body></html>';
  const body = '¡Hola, ' + r.n + '! Cumpliste otro mes en Genefit.\n\n' + x.n + ' entreno' + num(x.n) + (mas ? ' (' + mas + ')' : '') + '\n' + datos.map(d => d[0] + ' ' + d[1]).join('\n') +
    (x.ev.length ? '\n\n' + x.ev.map(e => e[0] + ': ' + e[1]).join('\n') : '') + (x.sube.length ? '\n\nDonde más subiste:\n' + x.sube.map(e => e[0] + ': de ' + coma(e[1]) + ' a ' + coma(e[2]) + ' kg').join('\n') : '') + (x.med.length ? '\n\nMedallas que ganaste: ' + x.med.join(', ') : '') + (x.meta ? '\n\nTu meta: ' + x.meta[0] + ', ' + Math.floor(x.meta[1]) + ' %' : '') +
    (x.ef ? '\n\nEste mes también te medí. Tus medidas están en Genefit, no por correo.' : '') + '\n\n' + x.fin + '\nGene, tu entrenadora\n\nVer tu progreso: https://genefit-cr.github.io\n\nPara no recibir este reporte, entra a Genefit, toca tu inicial arriba a la derecha y apágalo.';
  return { to: r.e, name: 'Genefit', subject: r.n + ', tu evaluación del mes: ' + x.n + ' entreno' + num(x.n), body: body, htmlBody: html };
}

// Manda un reporte de muestra, con datos inventados, a DESTINOS. Desde el editor: Ejecutar → probarReporte.
function probarReporte() {
  MailApp.sendEmail(reporteDe({ n: 'Hacziel', s: 'm', e: PropertiesService.getScriptProperties().getProperty('DESTINOS') }, EJEMPLO_MES));
}
const EJEMPLO_MES = { n: 14, min: 640, kg: 48250, pr: 6, sem: 4, pn: 11, ef: true,
  ev: [['Constancia', 'Entrenaste 4 de las 4 semanas, 14 veces en total. Fueron 3 más que el mes anterior.'], ['Fuerza', 'Subiste el peso en 5 ejercicios.'], ['Músculos', 'Lo que más trabajaste: cuádriceps, pecho y glúteos. Lo que menos: femorales.'], ['Para el próximo mes', 'Pregúntale a Gene si te conviene más trabajo de femorales.']],
  sube: [['Sentadilla con barra', 50, 60], ['Press de banca', 40, 45], ['Remo con barra', 35, 40]], med: ['25 entrenos', '8 semanas seguidas'], meta: ['Entrenar 3 veces por semana', 75], fin: 'Entrenaste más que el mes anterior. Así se construye el progreso.' };
