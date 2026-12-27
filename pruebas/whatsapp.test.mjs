// El programa que escribe por WhatsApp (avisos-whatsapp/Codigo.gs), con Google, Firebase y Meta simulados.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const cache = new Map(), enviados = []; let meta = 200;
const props = { WA_TOKEN: 'llave', WA_NUMERO_ID: '1', WA_DESTINOS: '506 8888-0000, 50670000000', COACH_UID: 'coach' };
const resp = (c, o = {}) => ({ getResponseCode: () => c, getContentText: () => JSON.stringify(o) });
const ctx = vm.createContext({ console: { warn() {}, log() {} },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null }) },
  CacheService: { getScriptCache: () => ({ get: k => cache.get(k) ?? null, put: (k, v) => cache.set(k, v), remove: k => cache.delete(k) }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  ContentService: { createTextOutput: t => t },
  Utilities: { base64DecodeWebSafe: t => Buffer.from(t, 'base64url'), newBlob: b => ({ getDataAsString: () => b.toString() }) },
  UrlFetchApp: { fetch(u, o) {
    if (u.startsWith('https://graph.facebook.com/')) { if (meta === 200) enviados.push(JSON.parse(o.payload)); return resp(meta); }
    return o.headers.Authorization.endsWith('.buena') ? resp(200, { fields: { alias: { stringValue: 'Ana\n  Pérez' } } }) : resp(401);
  } } });
vm.runInContext(readFileSync(new URL('../avisos-whatsapp/Codigo.gs', import.meta.url), 'utf8'), ctx);
const sesion = (uid, firma = 'buena') => 'x.' + Buffer.from(JSON.stringify({ user_id: uid })).toString('base64url') + '.' + firma;
const manda = (tipo, s) => assert.equal(ctx.doPost({ postData: { contents: JSON.stringify({ tipo, sesion: s }) } }), 'ok');
manda('registro', sesion('ana'));
assert.deepEqual(enviados.map(m => m.to), ['50688880000', '50670000000']);
assert.equal(enviados[0].template.components[0].parameters[0].text, 'Ana Pérez se registró en Genefit');
manda('ingreso', sesion('ana')); manda('registro', sesion('ana')); assert.equal(enviados.length, 2, 'sin repetir');
manda('ingreso', sesion('luis', 'falsa')); manda('ingreso', sesion('coach')); manda('toString', sesion('eva')); manda('ingreso', 'basura');
assert.equal(ctx.doPost({}), 'ok'); assert.equal(enviados.length, 2, 'sesión falsa, coach o tipo raro no avisan');
meta = 500; manda('ingreso', sesion('eva')); meta = 200; manda('ingreso', sesion('eva')); assert.equal(enviados.length, 4, 'si falla se puede reintentar');
console.log('whatsapp: TODO BIEN');
