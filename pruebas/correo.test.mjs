// El programa que manda los correos (avisos-correo/Codigo.gs), con Google y Firebase simulados.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const props = new Map([['DESTINOS', 'coach@genefit.test']]), cache = new Map(), enviados = []; let falla = false;
const resp = (c, o = {}) => ({ getResponseCode: () => c, getContentText: () => JSON.stringify(o) });
const ctx = vm.createContext({ console: { warn() {} },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props.get(k) ?? null, setProperty: (k, v) => props.set(k, v) }) },
  CacheService: { getScriptCache: () => ({ get: k => cache.get(k) ?? null, put: (k, v) => cache.set(k, v) }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  ContentService: { createTextOutput: t => t },
  Utilities: { base64DecodeWebSafe: t => Buffer.from(t, 'base64url'), newBlob: b => ({ getDataAsString: () => b.toString() }) },
  MailApp: { sendEmail: m => { if (falla) throw new Error('cupo'); enviados.push(m); } },
  UrlFetchApp: { fetch: (u, o) => o.headers.Authorization.endsWith('.buena') ? resp(200, { fields: { alias: { stringValue: 'Ana\n  Pérez' } } }) : resp(401) } });
vm.runInContext(readFileSync(new URL('../avisos-correo/Codigo.gs', import.meta.url), 'utf8'), ctx);
const sesion = (uid, firma = 'buena') => 'x.' + Buffer.from(JSON.stringify({ user_id: uid })).toString('base64url') + '.' + firma;
const manda = (tipo, s) => assert.equal(ctx.doPost({ postData: { contents: JSON.stringify({ tipo, sesion: s }) } }), 'ok');
manda('registro', sesion('ana'));
assert.equal(enviados[0].subject, 'Ana Pérez se registró en Genefit'); assert.equal(enviados[0].to, 'coach@genefit.test');
manda('ingreso', sesion('ana')); manda('registro', sesion('ana')); assert.equal(enviados.length, 1, 'sin repetir');
manda('ingreso', sesion('luis', 'falsa')); manda('toString', sesion('eva')); manda('ingreso', 'basura');
assert.equal(ctx.doPost({}), 'ok'); assert.equal(enviados.length, 1, 'sesión falsa o tipo raro no avisan');
falla = true; manda('ingreso', sesion('eva')); falla = false; manda('ingreso', sesion('eva')); assert.equal(enviados.length, 2, 'si falla se puede reintentar');
assert.equal(ctx.limpio('Ana www.malo.com/x <b>'), 'Ana www malo com x b', 'el nombre no lleva enlaces');
for (let i = 0; i < 90; i++) manda('ingreso', sesion('muchos' + i));
assert.ok(enviados.length <= 60, 'tope diario'); const antes = enviados.length;
props.set('CUPO', '2020-01-01|60'); manda('ingreso', sesion('otrodia')); assert.equal(enviados.length, antes + 1, 'al otro día vuelve a avisar');
// Dos destinatarios: a los dos les llega, el tope baja a la mitad (Gmail cuenta a cada persona) y la prueba va solo al primero
props.set('DESTINOS', 'uno@genefit.test, dos@genefit.test'); props.delete('CUPO'); let n = enviados.length;
for (let i = 0; i < 40; i++) manda('ingreso', sesion('par' + i));
assert.equal(enviados.length - n, 30); assert.equal(enviados.at(-1).to, 'uno@genefit.test,dos@genefit.test');
ctx.enviar('Prueba', ctx.destinos()[0]); assert.equal(enviados.at(-1).to, 'uno@genefit.test');
console.log('correo: TODO BIEN');
