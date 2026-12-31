// Olvidé mi clave: pide el correo, abre el enlace en Genefit, guarda la clave nueva y entra. Se corre con:  bash pruebas/correr.sh clave.test.mjs
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const NM = new URL('./node_modules/firebase/', import.meta.url).pathname;
const OUT = new URL('./capturas', import.meta.url).pathname; mkdirSync(OUT, { recursive: true });
const SITIO = 'http://localhost:8766/', MAIL = 'clave@genefit.test';
const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
const mal = [];
async function nueva(url = SITIO) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-CR', serviceWorkers: 'block' });
  await ctx.route(u => !/^http:\/\/(127\.0\.0\.1|localhost):/.test(u.href), r => { const u = r.request().url();
    return u.startsWith('https://www.gstatic.com/firebasejs/') ? r.fulfill({ path: NM + u.split('/').pop(), contentType: 'text/javascript' }) : r.abort(); });
  const p = await ctx.newPage(); p.setDefaultTimeout(10000); p.on('pageerror', e => mal.push('error JS: ' + e.message));
  await p.goto(url); return p;
}
const ver = (p, t) => p.getByText(t).first().waitFor();
const entrar = async (p, clave) => { await p.fill('#amail', MAIL); await p.fill('#aclave', clave); await p.click('#abtn'); };
try {
  const A = await nueva(); await A.getByText('Soy nuevo: crear cuenta').click();
  await A.fill('#anom', 'Ana'); await A.fill('#amail', MAIL); await A.getByRole('radio', { name: 'Mujer' }).click(); await A.fill('#aclave', 'Vieja-2026!'); await A.click('#abtn');
  await A.waitForFunction(() => S.me);

  const B = await nueva(); await B.getByRole('button', { name: 'Olvidé mi clave' }).click(); await B.fill('#amail', MAIL);
  const pedido = B.waitForRequest(r => /sendOobCode/.test(r.url()) && r.method() === 'POST'); await B.click('#abtn'); await ver(B, 'Revisa tu correo');
  const q = await pedido;
  if (q.postDataJSON().continueUrl !== 'https://genefit-cr.github.io/') mal.push('El correo no lleva el enlace de regreso a Genefit');
  if (q.headers()['x-firebase-locale'] !== 'es') mal.push('El correo no se pide en español');
  const { oobCodes } = await (await fetch('http://127.0.0.1:9099/emulator/v1/projects/genefit-test/oobCodes', { headers: { Authorization: 'Bearer owner' } })).json();
  const enlace = SITIO + '?mode=resetPassword&oobCode=' + encodeURIComponent(oobCodes.filter(c => c.email === MAIL).pop().oobCode) + '&lang=es';

  const C = await nueva(enlace); await ver(C, 'clave nueva'); await ver(C, MAIL);
  await C.fill('#rclave', 'Nueva-2026!'); await C.fill('#rclave2', 'Otra-2026!'); await C.click('#rbtn'); await ver(C, 'no son iguales');
  await C.screenshot({ path: OUT + '/clave-form.png' });
  await C.fill('#rclave2', 'Nueva-2026!'); await C.click('#rbtn'); await C.waitForFunction(() => S.me && !S.reset);

  const D = await nueva(); await entrar(D, 'Vieja-2026!'); await ver(D, /incorrect/); await entrar(D, 'Nueva-2026!'); await D.waitForFunction(() => S.me);
  const E = await nueva(enlace); await ver(E, 'Este enlace ya no sirve');
} catch (e) { mal.push('FALLÓ: ' + e.message.split('\n').slice(0, 3).join(' | ')); }
console.log(mal.length ? 'PROBLEMAS:\n' + mal.join('\n') : 'Clave nueva OK');
await b.close(); process.exit(mal.length ? 1 : 0);
