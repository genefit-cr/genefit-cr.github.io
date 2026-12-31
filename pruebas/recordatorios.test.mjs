// El programa que manda los recordatorios (avisos-correo/Recordatorios.gs) y el texto que arma el teléfono (sw.js), con Google simulado.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash, randomUUID, createPublicKey, verify } from 'node:crypto';
import vm from 'node:vm';
const props = new Map([['DESTINOS', 'coach@genefit.test']]), cache = new Map(), correos = [], push = []; let ahora = 0, codigo = 201;
const DOCS = {}, resp = (c, o = {}) => ({ getResponseCode: () => c, getContentText: () => JSON.stringify(o) });
class Reloj extends Date { constructor(...a) { a.length ? super(...a) : super(ahora); } static now() { return ahora; } }
const con = b => [...b].map(x => x > 127 ? x - 256 : x);
const ctx = vm.createContext({ console: { warn(x) { if (/Error/.test(x)) throw new Error(x); }, log() {} }, Date: Reloj,
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props.get(k) ?? null, setProperty: (k, v) => props.set(k, v), deleteProperty: k => props.delete(k), getProperties: () => Object.fromEntries(props), getKeys: () => [...props.keys()] }) },
  CacheService: { getScriptCache: () => ({ get: k => cache.get(k) ?? null, put: (k, v) => cache.set(k, v) }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }, ContentService: { createTextOutput: t => t },
  Utilities: { base64DecodeWebSafe: t => Buffer.from(t, 'base64url'), newBlob: b => ({ getDataAsString: () => b.toString(), getBytes: () => con(Buffer.from(b)) }), getUuid: randomUUID, DigestAlgorithm: { SHA_256: 1 },
    computeDigest: (_, b) => con(createHash('sha256').update(Buffer.from(b)).digest()), base64EncodeWebSafe: b => { const t = Buffer.from(b).toString('base64url'); return t + '='.repeat((4 - t.length % 4) % 4); } },
  MailApp: { sendEmail: m => correos.push(m) },
  UrlFetchApp: { fetch: (u, o) => { if (o.method === 'post') { push.push([u, o.headers]); return resp(codigo); }
    const [col, id] = u.split('/').slice(-2), [uid, firma] = [JSON.parse(Buffer.from(o.headers.Authorization.split('.')[1], 'base64url')).user_id, o.headers.Authorization.split('.')[2]];
    return firma === 'buena' && (uid === id || uid === 'coach') && DOCS[col + '/' + id] ? resp(200, { fields: DOCS[col + '/' + id] }) : resp(403); } } });
for (const f of ["Codigo.gs", "Recordatorios.gs", "Reportes.gs", "ReportePDF.gs"]) vm.runInContext(readFileSync(new URL('../avisos-correo/' + f, import.meta.url), 'utf8'), ctx);
const sesion = (uid, firma = 'buena') => 'x.' + Buffer.from(JSON.stringify({ user_id: uid, email: uid + '@genefit.test' })).toString('base64url') + '.' + firma;
const horario = (uid, x = {}, firma) => assert.equal(ctx.doPost({ postData: { contents: JSON.stringify({ tipo: 'horario', sesion: sesion(uid, firma), hasta: 4e12, ...x }) } }), 'ok');
const pon = (id, alias, horas, x = {}) => { DOCS['clientes/' + id] = { alias: { stringValue: alias } }; DOCS['acceso/' + id] = { dias: { arrayValue: { values: Object.keys(horas).map(d => ({ integerValue: d })) } }, horas: { mapValue: { fields: Object.fromEntries(Object.entries(horas).map(([d, h]) => [d, { stringValue: h }])) } }, ...x }; };
const cr = (dia, h, m = 0) => Date.UTC(2027, 0, 4 + dia, h + 6, m); // lunes 4 de enero de 2027, hora de Costa Rica
const corre = t => { ahora = t; const a = correos.length, b = push.length; ctx.recordar(); return [correos.length - a, push.length - b]; };
const R = id => JSON.parse(props.get('R_' + id) || 'null');

// Anotar: solo la misma persona o la coach, y solo lo que la coach programó
pon('laura', 'Laura Mora', { 0: '18:00', 2: '06:30', 4: '13:00' }); ahora = cr(0, 8);
horario('laura', {}, 'falsa'); horario('intruso', { cid: 'laura' }); assert.equal(R('laura'), null, 'nadie más la anota');
horario('coach', { cid: 'laura' }); assert.equal(R('laura').e, undefined, 'la coach no trae el correo del cliente'); assert.deepEqual(corre(cr(0, 16)), [0, 0], 'sin correo ni teléfono, espera');
horario('laura'); assert.equal(R('laura').e, 'laura@genefit.test');
pon('nadie', 'Nadie', {}); horario('nadie', { horas: { 0: '10:00' } }); assert.deepEqual(R('nadie').horas, {}, 'sin horas de la coach no se programa'); assert.deepEqual(corre(cr(0, 8, 30)), [0, 0]);
// Sale solo: el correo quedó anotado al abrir la app y basta con que la coach ponga la hora
delete DOCS['acceso/nadie']; props.delete('R_nadie'); horario('nadie'); assert.equal(R('nadie').e, 'nadie@genefit.test', 'recién registrado, sin acceso todavía');
pon('nadie', 'Nadie', { 0: '11:00' }); horario('coach', { cid: 'nadie' }); assert.deepEqual(corre(cr(0, 9)), [1, 0], 'sin que el cliente haga nada'); correos.length = 0; props.delete('R_nadie');

// Dos horas antes, una sola vez, con nombre y hora
assert.deepEqual(corre(cr(0, 15, 45)), [0, 0], 'todavía no'); assert.deepEqual(corre(cr(0, 16)), [1, 0], 'dos horas antes'); assert.deepEqual(corre(cr(0, 16, 15)), [0, 0], 'sin repetir');
assert.equal(correos[0].to, 'laura@genefit.test'); assert.equal(correos[0].subject, '¡Hola, Laura! Hoy entrenas a las 6:00 p. m.'); assert.match(correos[0].body, /Hoy tienes entrenamiento a las 6:00 p\. m\. con Gene\.\n./);
assert.equal(correos[0].name, 'Génesis · Genefit'); assert.equal('replyTo' in correos[0], false); props.set('CONTACTO', 'gene@genefit.test'); assert.equal(ctx.correoDe('a@b.test', ctx.mensaje('A', { h: '18:00' }, cr(0, 16))).replyTo, 'gene@genefit.test', 'las respuestas van a la coach');
// Cierra con una frase profunda, que cambia de un día a otro y no repite el mismo día de la semana siguiente
assert.match(correos[0].body, /\n\n«.{60,}»\n\nVer tu rutina: /); assert.doesNotMatch(correos[0].body, /Te llega porque/);
const fr = i => ctx.mensaje('A', { h: '18:00' }, cr(i, 16)).f; assert.equal(new Set(Array.from({ length: 15 }, (_, i) => fr(i))).size, 15); assert.notEqual(fr(0), fr(7));
// Temprano: la noche anterior
assert.deepEqual(corre(cr(1, 19, 45)), [0, 0]); assert.deepEqual(corre(cr(1, 20)), [1, 0], 'la noche anterior'); assert.match(correos[1].subject, /Mañana entrenas a las 6:30 a\. m\./); assert.deepEqual(corre(cr(2, 5)), [0, 0]);
// Si cambia la hora de hoy, avisa de nuevo con la nueva; ya empezado, no avisa
pon('laura', 'Laura Mora', { 4: '13:00' }); horario('coach', { cid: 'laura' }); assert.equal(R('laura').e, 'laura@genefit.test', 'la coach no borra el correo');
assert.deepEqual(corre(cr(4, 11)), [1, 0]); assert.match(correos[2].subject, /a la 1:00 p\. m\./); pon('laura', 'Laura Mora', { 4: '15:00' }); horario('coach', { cid: 'laura' }); assert.deepEqual(corre(cr(4, 13)), [1, 0]);
assert.deepEqual(corre(cr(11, 15)), [0, 0], 'a la hora de empezar ya no');
// No se puede apagar; vencido o suspendido no sale
horario('laura', { off: true }); assert.equal(R('laura').off, undefined, 'no se apaga'); assert.ok(ctx.toca(R('laura'), cr(11, 14)));
horario('laura', { hasta: cr(11, 12) }); assert.deepEqual(corre(cr(11, 14)), [0, 0], 'paquete vencido');
pon('laura', 'Laura Mora', { 4: '15:00' }, { bloqueado: { booleanValue: true } }); horario('laura'); assert.deepEqual(corre(cr(11, 14)), [0, 0], 'suspendido');
pon('laura', 'Laura Mora', { 4: '15:00' });

// Al teléfono: firma válida, y el correo siempre, aunque el teléfono ya no exista
ctx.prepararLlave(); const pub = props.get('LLAVE_PUB'), priv = props.get('LLAVE'); ctx.prepararLlave(); assert.equal(props.get('LLAVE'), priv, 'la llave no se cambia sola');
const sub = 'https://fcm.googleapis.com/fcm/send/abc123:XYZ_0987654321'; horario('laura', { sub: 'https://malo.com/robar/datos/123456' }); assert.deepEqual(R('laura').subs, [], 'solo servicios conocidos');
horario('laura', { sub }); horario('laura', { sub }); assert.deepEqual(R('laura').subs, [sub]);
assert.deepEqual(corre(cr(11, 14)), [1, 1]); const [u, h] = push[0]; assert.equal(u, sub); assert.equal(h.TTL, '7200');
const [, t, k] = h.Authorization.match(/^vapid t=(.+), k=(.+)$/); assert.equal(k, pub); const raw = Buffer.from(pub, 'base64url'); assert.equal(raw.length, 65);
const key = createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: raw.subarray(1, 33).toString('base64url'), y: raw.subarray(33).toString('base64url') }, format: 'jwk' }), [a, c, f] = t.split('.');
assert.ok(verify('sha256', Buffer.from(a + '.' + c), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(f, 'base64url')), 'firma ES256'); const j = JSON.parse(Buffer.from(c, 'base64url')); assert.equal(j.aud, 'https://fcm.googleapis.com'); assert.ok(j.exp > ahora / 1000 && j.exp <= ahora / 1000 + 86400);
codigo = 410; assert.deepEqual(corre(cr(18, 14)), [1, 1], 'teléfono perdido: correo'); assert.deepEqual(R('laura').subs, []); codigo = 201;
horario('laura', { sub }); horario('laura', { quita: sub }); assert.deepEqual(R('laura').subs, []);
// Un dato dañado no detiene a los demás, y hay tope diario
props.set('R_malo', '{'); for (let i = 0; i < 50; i++) { pon('m' + i, 'M' + i, { 0: '10:00' }); horario('m' + i); }
const w = ctx.console.warn; ctx.console.warn = () => {}; assert.deepEqual(corre(cr(21, 9)), [35, 0], 'tope de correos'); ctx.console.warn = w;
// Eliminado: se borra
pon('laura', 'Laura', { 4: '15:00' }, { eliminado: { booleanValue: true } }); horario('coach', { cid: 'laura' }); assert.equal(R('laura'), null);

// El texto del teléfono
const sw = vm.createContext({ self: { addEventListener() {}, location: {} }, Date, Math, Object, caches: {} }); vm.runInContext(readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), sw);
const d = (h, m = 0) => new Date(2027, 0, 4, h, m), T = (horas, x) => sw.textoRecordatorio({ n: 'Laura', horas }, x);
assert.equal(T({ 0: '18:00' }, d(16)).t, '¡Hola, Laura!'); assert.match(T({ 0: '18:00' }, d(16)).b, /^Hoy tienes entrenamiento a las 6:00 p\. m\. con Gene\. ./); assert.match(T({ 1: '06:00' }, d(20)).b, /^Mañana tienes entrenamiento a las 6:00 a\. m\./);
assert.match(T({ 0: '10:00' }, d(16)).b, /Abre Genefit para ver la hora/); assert.match(sw.textoRecordatorio(null).b, /Se acerca tu entrenamiento/);
console.log('recordatorios: TODO BIEN');
