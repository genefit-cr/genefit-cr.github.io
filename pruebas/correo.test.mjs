// El programa que manda los correos (avisos-correo/Codigo.gs), con Google y Firebase simulados.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const cache = new Map(), enviados = []; let falla = false;
const resp = (c, o = {}) => ({ getResponseCode: () => c, getContentText: () => JSON.stringify(o) });
const ctx = vm.createContext({ console: { warn() {} },
  PropertiesService: { getScriptProperties: () => ({ getProperty: () => 'coach@genefit.test' }) },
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
console.log('correo: TODO BIEN');
