/* Avisos de Genefit por correo. Va en https://script.google.com, implementado como aplicación web
   (se ejecuta como: yo; acceso: cualquier persona).
   La página avisa qué pasó y manda la sesión del cliente. Aquí se comprueba con Firebase quién es
   y se le escribe a la coach.
   Tope: MAX_DIA correos al día entre todos, para que nadie llene el buzón.
   Propiedad del script: DESTINOS = correos que reciben, separados por coma. */
const BASE = 'https://firestore.googleapis.com/v1/projects/genefit-1a52a/databases/(default)/documents/';
// Qué se escribe y cada cuántos segundos puede repetirse por cliente.
const AVISOS = {
  ingreso: ['ingresó a Genefit', 4 * 3600],
  registro: ['se registró en Genefit', 6 * 3600],
  entreno: ['terminó su entreno', 20 * 60],
  compra: ['hizo una compra. Confirma el pago en Genefit', 5 * 60],
};

const MAX_DIA = 60; // Gmail cuenta a cada persona: con dos en DESTINOS son 30 avisos

function doPost(e) {
  try { const d = JSON.parse(e.postData.contents); if (d.tipo === 'horario') programar(d); else if (d.tipo === 'mes') resumir(d); else avisar(d); } catch (err) { console.warn(String(err)); }
  return ContentService.createTextOutput('ok'); // siempre igual: no le cuenta nada a quien pregunte
}

function avisar(d) {
  const aviso = Object.prototype.hasOwnProperty.call(AVISOS, d.tipo) && AVISOS[d.tipo];
  if (!aviso || typeof d.sesion !== 'string' || d.sesion.length > 4000) return;
  const uid = uidDe(d.sesion);
  if (!/^[\w-]{1,128}$/.test(uid)) return;
  // Firestore solo entrega la ficha si la sesión es auténtica y es de ese mismo cliente.
  const r = UrlFetchApp.fetch(BASE + 'clientes/' + uid, { headers: { Authorization: 'Bearer ' + d.sesion }, muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) return;
  const f = JSON.parse(r.getContentText()).fields || {}, nombre = limpio(f.alias && f.alias.stringValue);
  const cache = CacheService.getScriptCache(), candado = LockService.getScriptLock();
  candado.waitLock(10000);
  try {
    if (cache.get(d.tipo + uid)) return;
    if (!hayCupo('CUPO', Math.floor(MAX_DIA / destinos().length))) return;
    enviar(nombre + ' ' + aviso[0]);
    cache.put(d.tipo + uid, '1', aviso[1]);
    if (d.tipo === 'registro') cache.put('ingreso' + uid, '1', AVISOS.ingreso[1]); // recién registrado: un solo aviso
  } finally { candado.releaseLock(); }
}

function uidDe(sesion) { const j = datosDe(sesion); return String(j.user_id || j.sub || ''); }
function datosDe(sesion) {
  const p = sesion.split('.')[1] || '';
  return JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(p + '='.repeat((4 - p.length % 4) % 4))).getDataAsString());
}

// Cuenta los correos de hoy.
function hayCupo(cual, tope) {
  const p = PropertiesService.getScriptProperties(), hoy = new Date().toISOString().slice(0, 10), [dia, n] = (p.getProperty(cual) || '').split('|');
  const van = dia === hoy ? +n || 0 : 0;
  if (van >= tope) return false;
  p.setProperty(cual, hoy + '|' + (van + 1)); return true;
}

// Solo letras, números y espacios: así el nombre no puede traer un enlace.
function limpio(n) { return String(n || '').replace(/[^\p{L}\p{N}'’ -]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 40) || 'Un cliente'; }

// Quienes reciben los avisos. Las pruebas del editor van solo al primero.
function destinos() { return PropertiesService.getScriptProperties().getProperty('DESTINOS').split(',').map(c => c.trim()).filter(Boolean); }

function enviar(texto, para = destinos().join(',')) {
  MailApp.sendEmail({ to: para, name: 'Genefit', subject: texto,
    body: texto + '.\n\nAbrir Genefit: https://genefit-cr.github.io' });
}

// Para dar permiso y probar desde el editor: Ejecutar → probar.
function probar() { UrlFetchApp.fetch(BASE, { muteHttpExceptions: true }); enviar('Prueba: Ana ingresó a Genefit', destinos()[0]); }
