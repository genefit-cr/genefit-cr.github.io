/* Avisos de Genefit por WhatsApp. Se pega en https://script.google.com y se implementa como aplicación web.
   La página avisa qué pasó y manda la sesión del cliente. Aquí se comprueba con Firebase quién es
   y se le escribe a la coach. La llave de WhatsApp vive solo aquí, nunca en la página.

   Propiedades del script (Configuración del proyecto → Propiedades del script):
     WA_TOKEN      llave permanente de Meta
     WA_NUMERO_ID  identificador del número que envía
     WA_DESTINOS   números que reciben, con 506 y separados por coma
     COACH_UID     cuenta de la coach (sus propias entradas no avisan) */
const BASE = 'https://firestore.googleapis.com/v1/projects/genefit-1a52a/databases/(default)/documents/';
// Qué se escribe y cada cuántos segundos puede repetirse por cliente.
const AVISOS = {
  ingreso: ['ingresó a Genefit', 4 * 3600],
  registro: ['se registró en Genefit', 6 * 3600],
  entreno: ['terminó su entreno', 20 * 60],
};

function doPost(e) {
  try { avisar(JSON.parse(e.postData.contents)); } catch (err) { console.warn(String(err)); }
  return ContentService.createTextOutput('ok'); // siempre igual: no le cuenta nada a quien pregunte
}

function avisar(d) {
  const aviso = Object.prototype.hasOwnProperty.call(AVISOS, d.tipo) && AVISOS[d.tipo], prop = PropertiesService.getScriptProperties();
  if (!aviso || typeof d.sesion !== 'string' || d.sesion.length > 4000) return;
  const uid = uidDe(d.sesion);
  if (!/^[\w-]{1,128}$/.test(uid) || uid === prop.getProperty('COACH_UID')) return;
  // Firestore solo entrega la ficha si la sesión es auténtica y es de ese mismo cliente.
  const r = UrlFetchApp.fetch(BASE + 'clientes/' + uid, { headers: { Authorization: 'Bearer ' + d.sesion }, muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) return;
  const f = JSON.parse(r.getContentText()).fields || {}, nombre = limpio(f.alias && f.alias.stringValue);
  const cache = CacheService.getScriptCache(), candado = LockService.getScriptLock();
  candado.waitLock(10000);
  try {
    if (cache.get(d.tipo + uid)) return;
    cache.put(d.tipo + uid, '1', aviso[1]);
    if (d.tipo === 'registro') cache.put('ingreso' + uid, '1', AVISOS.ingreso[1]); // recién registrado: un solo aviso
  } finally { candado.releaseLock(); }
  if (!enviar(nombre + ' ' + aviso[0])) cache.remove(d.tipo + uid);
}

function uidDe(sesion) {
  const p = sesion.split('.')[1] || '';
  const j = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(p + '='.repeat((4 - p.length % 4) % 4))).getDataAsString());
  return String(j.user_id || j.sub || '');
}

// Meta no acepta saltos de línea ni espacios repetidos dentro del aviso.
function limpio(n) { return String(n || '').replace(/\s+/g, ' ').trim().slice(0, 40) || 'Un cliente'; }

function enviar(texto) {
  const prop = PropertiesService.getScriptProperties();
  const destinos = (prop.getProperty('WA_DESTINOS') || '').split(',').map(x => x.replace(/\D/g, '')).filter(Boolean);
  let bien = false;
  destinos.forEach(to => {
    const r = UrlFetchApp.fetch('https://graph.facebook.com/v23.0/' + prop.getProperty('WA_NUMERO_ID') + '/messages', {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { Authorization: 'Bearer ' + prop.getProperty('WA_TOKEN') },
      payload: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'template',
        template: { name: 'aviso_genefit', language: { code: 'es' }, components: [{ type: 'body', parameters: [{ type: 'text', text: texto }] }] } }),
    });
    if (r.getResponseCode() === 200) bien = true; else console.warn(r.getContentText());
  });
  return bien;
}

// Para probar desde el editor de Google: Ejecutar → probar.
function probar() { console.log(enviar('Prueba: Ana ingresó a Genefit') ? 'Enviado' : 'No salió; revisa el registro'); }
