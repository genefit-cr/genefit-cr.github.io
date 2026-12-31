/* Recordatorios de entreno. Va en el mismo proyecto que Codigo.gs, con un activador de tiempo:
   función recordar, cada 15 minutos.
   La app avisa cuando cambian los días u horas de alguien (tipo «horario»). Las horas se leen de Firestore,
   donde solo las escribe la coach: nadie puede programarse correos por su cuenta.
   El correo de cada cliente se anota la primera vez que abre Genefit, aunque todavía no tenga horas:
   así, cuando la coach las pone, el recordatorio sale solo, sin que la persona haga nada.
   El correo sale siempre; si la persona dio permiso, llega también al teléfono. Nadie lo puede apagar desde la app.
   La llave de los avisos al teléfono se crea una vez aquí (prepararLlave) y la parte privada nunca sale de este proyecto. */
const CR = -6 * 36e5; // Costa Rica no cambia de hora
const MAX_RECORDATORIOS = 35; // correos al día; con los 60 de Codigo.gs no se pasa del tope de Gmail (100)
const MAX_ANOTADOS = 1500; // las propiedades del programa tienen tope de tamaño
const FRASES = ['Cada sesión suma. ¡Vamos con todo!', 'Llegar ya es ganar la mitad.', 'Hoy das un paso más hacia tu meta.', 'Tu esfuerzo de hoy se nota mañana.',
  'Tienes más fuerza de la que crees.', 'Un día a la vez, un kilo a la vez.', 'Tu yo de mañana te lo va a agradecer.'];
// Cierre del correo: una distinta cada día. Son 15 para que no caiga siempre la misma en el mismo día de la semana.
const PROFUNDAS = [
  'No entrenas solo para cambiar tu cuerpo. Entrenas para demostrarte que cumples lo que te prometes.',
  'La fuerza que buscas no aparece el día que todo es fácil. Nace el día que no tenías ganas y aun así llegaste.',
  'Tu cuerpo va a guardar cada esfuerzo que nadie vio. Nada de lo que haces por ti se pierde.',
  'Hay una versión de ti que está esperando que no te rindas. Cada entreno te acerca a conocerla.',
  'No compitas con nadie. La única persona a la que tienes que superar es la que ayer pensó en dejarlo.',
  'Lo que hoy te pesa, mañana te sostiene. Así se construye la fuerza, y así se construye la vida.',
  'Una hora para ti no es egoísmo. Es cuidar a la persona que cuida de todo lo demás.',
  'La motivación te trae un día. La disciplina te trae de vuelta cuando la motivación se fue, y ahí es donde cambias.',
  'No mires todo lo que falta. Mira de dónde vienes: ya hiciste cosas que antes te parecían imposibles.',
  'El cansancio se va en unas horas. El orgullo de no haberte fallado se queda contigo.',
  'Los grandes cambios casi nunca se sienten grandes. Se sienten como un día normal en el que decidiste ir.',
  'Trata a tu cuerpo como el hogar donde vas a vivir toda la vida. Cada entreno es una forma de agradecerle.',
  'Puedes ir lento, puedes tener días malos, puedes volver a empezar. Mientras sigas, vas ganando.',
  'Levantar peso también es soltar peso: deja en el gimnasio lo que te preocupa y sal con el alma más ligera.',
  'Un día vas a mirar atrás y vas a entender que el momento en que todo cambió fue uno como este.'];
// Solo los servicios de avisos de los navegadores: el servidor no visita ninguna otra dirección.
const PUSH = /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[\w-]+\.push\.apple\.com|[\w.-]+\.notify\.windows\.com)\/[\w\-./:=%?&~]{10,900}$/;

/* ---------- La app avisa que cambió un horario ---------- */
function programar(d) {
  if (typeof d.sesion !== 'string' || d.sesion.length > 4000) return;
  const yo = uidDe(d.sesion), cid = typeof d.cid === 'string' ? d.cid : yo;
  if (!/^[\w-]{1,128}$/.test(yo) || !/^[\w-]{1,128}$/.test(cid)) return;
  // Firestore solo entrega estos datos a la misma persona o a la coach.
  const c = leer('clientes/' + cid, d.sesion), a = (c && leer('acceso/' + cid, d.sesion)) || {};
  if (!c) return;
  const dias = ((a.dias && a.dias.arrayValue && a.dias.arrayValue.values) || []).map(v => +v.integerValue), h = (a.horas && a.horas.mapValue && a.horas.mapValue.fields) || {}, horas = {};
  dias.forEach(x => { const v = h[x] && h[x].stringValue; if (/^([01]\d|2[0-3]):[0-5]\d$/.test(v || '')) horas[x] = v; });
  const no = k => !!(a[k] && a[k].booleanValue), P = PropertiesService.getScriptProperties(), candado = LockService.getScriptLock();
  candado.waitLock(10000);
  try {
    const k = 'R_' + cid, r = JSON.parse(P.getProperty(k) || '{}');
    if (no('eliminado')) { P.deleteProperty(k); return; }
    if (!r.horas && !Object.keys(horas).length && (cid !== yo || P.getKeys().length > MAX_ANOTADOS)) return;
    r.n = limpio(c.alias && c.alias.stringValue).split(' ')[0]; r.horas = horas; r.hasta = no('bloqueado') ? 0 : Math.max(0, +d.hasta || 0);
    if (cid === yo) { // el correo y los teléfonos solo los trae cada quien
      const correo = datosDe(d.sesion).email; if (typeof correo === 'string' && correo.length < 200) r.e = correo;
      r.subs = (r.subs || []).filter(s => s !== d.quita && s !== d.sub);
      if (typeof d.sub === 'string' && PUSH.test(d.sub)) r.subs = r.subs.concat(d.sub).slice(-3);
    }
    P.setProperty(k, JSON.stringify(r));
  } finally { candado.releaseLock(); }
}

function leer(ruta, sesion) {
  const r = UrlFetchApp.fetch(BASE + ruta, { headers: { Authorization: 'Bearer ' + sesion }, muteHttpExceptions: true });
  return r.getResponseCode() === 200 ? JSON.parse(r.getContentText()).fields || {} : null;
}

/* ---------- Cada 15 minutos ---------- */
function recordar() {
  const candado = LockService.getScriptLock(); candado.waitLock(20000);
  try {
    const P = PropertiesService.getScriptProperties(), T = P.getProperties(), ahora = Date.now();
    Object.keys(T).filter(k => k.startsWith('R_')).forEach(k => {
      try {
        const r = JSON.parse(T[k]), t = toca(r, ahora);
        if (t && entregar(r, mensaje(r.n, t, ahora))) { r.ult = (r.ult || []).concat(t.ini).slice(-3); P.setProperty(k, JSON.stringify(r)); }
      } catch (err) { console.warn(String(err)); }
    });
  } finally { candado.releaseLock(); }
  try { reportes(); } catch (err) { console.warn(String(err)); } // Reportes.gs
}

/* Dos horas antes. Si entrena antes de las 9 a. m., la noche anterior a las 8. */
function toca(r, ahora) {
  const hoy = Math.floor((ahora + CR) / 864e5) * 864e5 - CR;
  for (let i = 0; i < 2; i++) {
    const dia = hoy + i * 864e5, h = r.horas[(new Date(dia + CR).getUTCDay() + 6) % 7]; if (!h) continue;
    const min = +h.slice(0, 2) * 60 + +h.slice(3), ini = dia + min * 6e4, desde = min >= 540 ? ini - 72e5 : dia - 144e5;
    if (ahora >= desde && ahora < ini && ini <= r.hasta && !(r.ult || []).includes(ini)) return { ini: ini, h: h, man: i === 1 };
  }
  return null;
}

function horaTxt(h) { const H = +h.slice(0, 2), x = H % 12 || 12; return (x === 1 ? 'a la ' : 'a las ') + x + ':' + h.slice(3) + (H < 12 ? ' a. m.' : ' p. m.'); }
function mensaje(n, t, ahora) {
  return { t: '¡Hola, ' + n + '! ' + (t.man ? 'Mañana' : 'Hoy') + ' entrenas ' + horaTxt(t.h),
    b: '¡Hola, ' + n + '!\n\n' + (t.man ? 'Mañana' : 'Hoy') + ' tienes entrenamiento ' + horaTxt(t.h) + ' con Gene.\n' + (t.man ? 'Descansa bien y deja lista tu ropa.' : FRASES[Math.floor((ahora + CR) / 864e5) % FRASES.length]),
    f: PROFUNDAS[Math.floor((ahora + CR) / 864e5) % PROFUNDAS.length] };
}

function correoDe(para, m) {
  return firmado({ to: para, subject: m.t,
    body: m.b + '\n\n«' + m.f + '»\n\nVer tu rutina: https://genefit-cr.github.io' });
}

// Lo que ve el cliente como remitente. Propiedad CONTACTO = correo de la coach, a donde llega si alguien responde
// (no va escrito aquí porque el código es público).
function firmado(o) {
  const c = PropertiesService.getScriptProperties().getProperty('CONTACTO');
  o.name = 'Génesis · Genefit';
  if (c) o.replyTo = c;
  return o;
}

function entregar(r, m) {
  let ok = false;
  r.subs = (r.subs || []).filter(s => { const c = avisarTelefono(s); if (c >= 200 && c < 300) ok = true; return c !== 404 && c !== 410; });
  // El correo va siempre: si alguien silenció Genefit en su teléfono, desde aquí no se nota.
  if (!r.e || !hayCupo('CUPO_REC', MAX_RECORDATORIOS)) return ok;
  MailApp.sendEmail(correoDe(r.e, m));
  return true;
}

/* ---------- Aviso al teléfono (Web Push). Va vacío: el texto lo arma el propio teléfono ---------- */
function avisarTelefono(url) {
  if (!PUSH.test(url)) return 410;
  const P = PropertiesService.getScriptProperties(), d = P.getProperty('LLAVE'); if (!d) return 0;
  const origen = url.match(/^https:\/\/[^/]+/)[0], cache = CacheService.getScriptCache(); let jwt = cache.get('jwt' + origen);
  if (!jwt) {
    const b = o => web(bytesDe(JSON.stringify(o)));
    const base = b({ typ: 'JWT', alg: 'ES256' }) + '.' + b({ aud: origen, exp: Math.floor(Date.now() / 1000) + 43200, sub: 'https://genefit-cr.github.io' });
    jwt = base + '.' + web(firmar(BigInt('0x' + d), sha(bytesDe(base)))); cache.put('jwt' + origen, jwt, 18000);
  }
  return UrlFetchApp.fetch(url, { method: 'post', muteHttpExceptions: true, headers: { TTL: '7200', Urgency: 'high', Authorization: 'vapid t=' + jwt + ', k=' + P.getProperty('LLAVE_PUB') } }).getResponseCode();
}

// Se ejecuta una vez desde el editor. La pública (sale en el registro) va en LLAVE_AVISOS de index.html.
function prepararLlave() {
  const P = PropertiesService.getScriptProperties();
  if (!P.getProperty('LLAVE')) {
    const d = azar(), Q = porG(d);
    P.setProperty('LLAVE', d.toString(16).padStart(64, '0')); P.setProperty('LLAVE_PUB', web([4].concat(b32(Q[0]), b32(Q[1]))));
  }
  console.log(P.getProperty('LLAVE_PUB'));
}

/* Firma ES256 (curva P-256): Apps Script no la trae, y su editor no acepta 0n, 1n… */
const [N0, N1, N2, N3] = [0, 1, 2, 3].map(BigInt);
const cP = BigInt('0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff'), cN = BigInt('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551');
const cG = [BigInt('0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'), BigInt('0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5')];
const modP = (a, m) => { const r = a % m; return r < N0 ? r + m : r; };
function inverso(a, m) { let r = m, s = modP(a, m), t = N0, u = N1; while (s) { const q = r / s; [r, s] = [s, r - q * s]; [t, u] = [u, t - q * u]; } return modP(t, m); }
function sumar(A, B) {
  if (!A) return B; if (!B) return A;
  if (A[0] === B[0] && modP(A[1] + B[1], cP) === N0) return null;
  const l = A[0] === B[0] ? modP((N3 * A[0] * A[0] - N3) * inverso(N2 * A[1], cP), cP) : modP((B[1] - A[1]) * inverso(B[0] - A[0], cP), cP), x = modP(l * l - A[0] - B[0], cP);
  return [x, modP(l * (A[0] - x) - A[1], cP)];
}
function porG(k) { let R = null, Q = cG; for (; k; k >>= N1) { if (k & N1) R = sumar(R, Q); Q = sumar(Q, Q); } return R; }
function firmar(d, hash) {
  const z = BigInt('0x' + hex(hash));
  for (;;) { const k = azar(), r = porG(k)[0] % cN, s = modP(inverso(k, cN) * (z + r * d), cN); if (r && s) return b32(r).concat(b32(s)); }
}
// Azar de getUuid (122 bits cada uno), mezclado con SHA-256.
function azar() { let t = ''; for (let i = 0; i < 4; i++) t += Utilities.getUuid(); return BigInt('0x' + hex(sha(bytesDe(t)))) % (cN - N1) + N1; }
const hex = b => b.map(x => (x & 255).toString(16).padStart(2, '0')).join('');
const b32 = n => n.toString(16).padStart(64, '0').match(/../g).map(x => parseInt(x, 16));
const bytesDe = t => Utilities.newBlob(t).getBytes();
const sha = b => Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, b);
const web = b => Utilities.base64EncodeWebSafe(b.map(x => x > 127 ? x - 256 : x)).replace(/=+$/, '');

// Manda un recordatorio de muestra a DESTINOS, con el mismo texto que recibe un cliente. Desde el editor: Ejecutar → probarRecordatorio.
function probarRecordatorio() {
  const m = mensaje('Hacziel', { h: '18:00' }, Date.now());
  MailApp.sendEmail(correoDe(PropertiesService.getScriptProperties().getProperty('DESTINOS'), m));
}
