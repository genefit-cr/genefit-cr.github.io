/* PDF de la evaluación del mes. Lo usan la app (Descargar PDF) y el programa de correos: avisos-correo/ReportePDF.gs es una copia exacta de este archivo.
   Dibuja el PDF a mano, sin librerías, para que salga igual en el teléfono y en Google. PDFMES.crear(r) devuelve los bytes (0 a 255). */
var PDFMES = (() => {
  const W = 612, H = 792, M = 44, A = W - 2 * M; // carta
  const C = { bg: '#0E1013', card: '#191C21', alza: '#262B33', fg: '#F2F3F0', gris: '#AEB5BF', tenue: '#868D98', up: '#5FE08A' }, ACENTO = { m: '#529FFF', f: '#FF6699' };
  // Anchos de Helvetica (normal y negrita), del espacio a la virgulilla
  const AN = [[278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584], [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584]];
  const CU = {base:'M50 25L55 26 56 33Q66 36 72 39 79 43 80 54L82 72 86 92 89 106Q91 113 87 116 83 115 82 107L77 90 71 73 69 62 67 82Q65 92 68 102 72 116 71 134L67 156Q70 170 66 186L63 203 68 209Q66 212 56 211L56 200Q54 186 56 172L55 156Q54 134 51 116L50 116Z',
 F:[['trapecio','M55.500 30L57 35 66 38 55 37Z'],['pecho','M51 41Q60 37 67 42 69 50 65 56 58 60 51 56Z'],['hombros','M69 40Q77 42 78.500 51L78.500 57Q72 54 69 48Z'],['bíceps','M71.500 57Q77 58 79 62 80.500 69 79.500 74 75 74 73 70Z'],['antebrazos','M74.500 77Q79 75 81.500 78 84.500 88 85.500 99L82.500 100Q77.500 90 74.500 77Z'],['abdomen','M51 60H57.500V68H51ZM51 70H57.500V78H51ZM51 80H57.500V88H51ZM51 90H57.500Q57 102 51 108ZM59.500 61L65.500 58Q65 74 63.500 83L65 97 59.500 93Z'],['cuádriceps','M58 108Q66 103 69 113 70.500 132 65.500 149 61 154 58.500 148 55.500 128 58 108Z'],['aductores','M51.500 111L56 113Q55.500 124 56 136 52.500 124 51.500 111Z'],['pantorrillas','M65 159Q68 172 63.500 188L62 172ZM57.500 159L61 166 60 187Q55 174 57.500 159Z']],
 B:[['trapecio','M50.700 27L55 30Q60 36 67 39L58 47 50.700 68Z'],['hombros','M69 40Q77 42 78.500 51L78.500 57Q72 54 69 48Z'],['espalda media','M60 48L67 43 67 51 58 61 53 66Z'],['dorsales','M67.500 54Q68 67 64 80L58.500 87 52.500 71 58.500 63.500Z'],['zona lumbar','M50.700 74L57 90 56.500 98 50.700 101Z'],['tríceps','M71 57Q77 56 79.500 62 80.500 71 78.500 75 74.500 72 73 68Z'],['antebrazos','M74.500 77Q79 75 81.500 78 84.500 88 85.500 99L82.500 100Q77.500 90 74.500 77Z'],['abductores','M64 92L67 101 62 98Z'],['glúteos','M50.700 104Q60 98 67.500 104 71 114 66 121 57 125 50.700 120Z'],['femorales','M54 126Q62 127 68.500 122 69.500 138 65.500 153L57.500 154Q54.500 140 54 126Z'],['pantorrillas','M57.500 159Q62 156 66.500 160 69 172 63.500 186L59 186Q55 172 57.500 159Z']]};
  const NIVEL = ['', 'En camino', 'Bien', 'Excelente'], CP = { '–': 150, '—': 151, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '…': 133 };
  const miles = v => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ' '), dec = v => String(Math.round(v * 10) / 10).replace('.', ',');
  const f2 = v => String(Math.round(v * 100) / 100), rgb = c => [1, 3, 5].map(i => f2(parseInt(c.slice(i, i + 2), 16) / 255)).join(' ');
  const base = c => { const b = c.normalize('NFD')[0]; return b >= ' ' && b <= '~' ? b : 'n'; };
  const ancho = (t, z, b) => [...String(t)].reduce((s, c) => s + AN[b ? 1 : 0][base(c).charCodeAt(0) - 32], 0) * z / 1000;
  const cod = t => [...String(t)].map(c => { const n = CP[c] || c.charCodeAt(0); return n > 255 || n < 32 ? '?' : (c === '(' || c === ')' || c === '\\' ? '\\' : '') + String.fromCharCode(n); }).join('');
  const partir = (t, an, z, b) => { const L = []; let a = ''; for (const p of String(t).split(' ')) { const x = a ? a + ' ' + p : p; if (a && ancho(x, z, b) > an) { L.push(a); a = p; } else a = x; } if (a) L.push(a); return L; };
  const corto = (t, an, z, b) => { t = String(t); if (ancho(t, z, b) <= an) return t; while (t && ancho(t + '…', z, b) > an) t = t.slice(0, -1); return t.trim() + '…'; };

  function crear(r) {
    r = JSON.parse(JSON.stringify(r).replace(/[\u00a0\u2009\u202f]/g, ' ')); // espacios finos: la letra del PDF no los tiene
    const ac = ACENTO[r.s] || '#CBF23F', P = []; let o, y;
    const caja = (x, t, w, h, q, c) => { q = Math.min(q, w / 2, h / 2); const k = q * .4477, b = H - t - h, u = H - t, d = x + w, n = (...v) => v.map(f2).join(' ');
      if (w > 0 && h > 0) o.push(rgb(c) + ' rg ' + n(x + q, b) + ' m ' + n(d - q, b) + ' l ' + n(d - k, b, d, b + k, d, b + q) + ' c ' + n(d, u - q) + ' l ' + n(d, u - k, d - k, u, d - q, u) + ' c ' + n(x + q, u) + ' l ' + n(x + k, u, x, u - k, x, u - q) + ' c ' + n(x, b + q) + ' l ' + n(x, b + k, x + k, b, x + q, b) + ' c f'); };
    const txt = (x, t, s, z, b, c, al) => { if (al) x -= ancho(s, z, b) * (al === 'c' ? .5 : 1); o.push('BT /F' + (b ? 2 : 1) + ' ' + z + ' Tf ' + rgb(c) + ' rg ' + f2(x) + ' ' + f2(H - t) + ' Td (' + cod(s) + ') Tj ET'); };
    const parrafo = (x, t, s, an, z, b, c, il) => { const L = partir(s, an, z, b); L.forEach((l, i) => txt(x, t + z * .8 + i * il, l, z, b, c)); return L.length * il; };
    const trazo = (pts, g, c) => o.push(rgb(c) + ' RG ' + g + ' w 1 J ' + pts.map(p => f2(p[0]) + ' ' + f2(H - p[1]) + ' m ' + f2(p[2]) + ' ' + f2(H - p[3]) + ' l S').join(' '));
    // Contorno SVG (M L H V Q Z): e = escala, esp = reflejado
    const dibujo = (d, x0, y0, e, esp, c) => { const T = d.match(/[MLHVQZ]|-?\d*\.?\d+/g), s = []; let i = 0, m = '', x = 0, z = 0; const X = v => f2(x0 + (esp ? 100 - v : v) * e), Y = v => f2(H - y0 - v * e), n = () => +T[i++];
      while (i < T.length) { if (/[A-Z]/.test(T[i])) m = T[i++]; if (m === 'Z') { s.push('h'); continue; }
        if (m === 'Q') { const a = n(), b = n(), p = n(), q = n(); s.push([X(x + (a - x) * 2 / 3), Y(z + (b - z) * 2 / 3), X(p + (a - p) * 2 / 3), Y(q + (b - q) * 2 / 3), X(p), Y(q), 'c'].join(' ')); x = p; z = q; continue; }
        if (m === 'H') x = n(); else if (m === 'V') z = n(); else { x = n(); z = n(); } s.push(X(x) + ' ' + Y(z) + (m === 'M' ? ' m' : ' l')); if (m === 'M') m = 'L'; }
      o.push(rgb(c) + ' rg ' + s.join(' ') + ' f'); };
    const mezcla = (a, b, p) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * p + parseInt(b.slice(i, i + 2), 16) * (1 - p)).toString(16).padStart(2, '0')).join('');
    const hoja = () => { o = []; P.push(o); o.push(rgb(C.bg) + ' rg 0 0 ' + W + ' ' + H + ' re f'); caja(M, 34, 26, 26, 7, ac); const q = 34 + 13; trazo([[M + 9, q - 5, M + 9, q + 5], [M + 17, q - 5, M + 17, q + 5], [M + 6, q - 3, M + 6, q + 3], [M + 20, q - 3, M + 20, q + 3], [M + 9, q, M + 17, q]], 1.8, C.bg);
      txt(M + 36, 52, 'Genefit', 15, 1, C.fg); txt(W - M, 51, 'Evaluación mensual', 10.5, 0, C.gris, 'r'); y = 88; };
    const cabe = h => { if (y + h > H - 56) hoja(); }, titulo = (t, h) => { cabe(h + 34); txt(M, y + 14, t, 14.5, 1, C.fg); y += 28; };
    const barra = (x, t, w, p, c) => { caja(x, t, w, 6, 3, C.alza); if (p > 0) caja(x, t, Math.max(6, w * Math.min(1, p)), 6, 3, c); };

    /* Portada: quién, qué mes y los números */
    hoja(); y = 92; txt(M, y + 22, corto(r.nom, A, 30, 1), 30, 1, C.fg); txt(M, y + 44, r.rango + (r.mes ? '  •  Mes ' + r.mes + ' en Genefit' : ''), 11.5, 0, C.gris); y += 64;
    if (r.prueba) { caja(M, y, A, 26, 8, '#F5AE62'); txt(M + 14, y + 17, 'Ejemplo: los datos de este reporte son inventados.', 10.5, 1, C.bg); y += 40; }
    const K = [[miles(r.n), r.n === 1 ? 'entreno' : 'entrenos', r.n, r.pn], [miles(r.min), 'minutos', r.min, r.pmin], [miles(r.kg), 'kg levantados', r.kg, r.pkg], [miles(r.pr), r.pr === 1 ? 'récord personal' : 'récords personales', 0, 0]], cw = (A - 30) / 4;
    K.forEach(([v, l, x, p], i) => { const q = M + i * (cw + 10), d = Math.round(x - p); caja(q, y, cw, 78, 12, C.card); txt(q + 14, y + 32, v, 21, 1, i ? C.fg : ac); txt(q + 14, y + 48, l, 9.5, 0, C.gris); if (p && d) txt(q + 14, y + 65, corto(miles(Math.abs(d)) + (d > 0 ? ' más que antes' : ' menos que antes'), cw - 20, 8.5, 1), 8.5, 1, d > 0 ? C.up : C.tenue); });
    y += 98;
    if (r.logros.length) { titulo('Lo mejor de tu mes', 60); const h = r.logros.length * 21 + 19; caja(M, y, A, h, 12, C.card); r.logros.forEach((l, i) => { const t = y + 20 + i * 21; trazo([[M + 17, t, M + 20, t + 3.5], [M + 20, t + 3.5, M + 26, t - 4]], 2, ac); txt(M + 38, t + 4, corto(l, A - 54, 11.5, 0), 11.5, 0, C.fg); }); y += h + 20; }
    if (r.ev.length) { const an = A - 170, alto = e => Math.max(50, partir(e[1], an, 10.5, 0).length * 14.5 + 42); titulo('Tu evaluación', alto(r.ev[0]));
      r.ev.forEach(e => { const h = alto(e); cabe(h); caja(M, y, A, h, 12, C.card); txt(M + 16, y + 23, e[0], 12.5, 1, C.fg); parrafo(M + 16, y + 32, e[1], an, 10.5, 0, C.gris, 14.5); txt(W - M - 16, y + 23, NIVEL[e[2]] || '', 10.5, 1, e[2] > 1 ? ac : C.gris, 'r'); [1, 2, 3].forEach(k => caja(W - M - 16 - 96 + (k - 1) * 33, y + 32, 30, 5, 2.5, k <= e[2] ? ac : C.alza)); y += h + 8; }); y += 12; }

    /* Ritmo */
    if (r.semanas.length === 4) { titulo('Tu ritmo del mes', 134); const w = (A - 12) / 2; [['Entrenos', 0], ['Kilos levantados', 1]].forEach(([t, k], j) => { const x = M + j * (w + 12), mx = Math.max(1, ...r.semanas.map(s => s[k])), g = (w - 32 - 36) / 4; caja(x, y, w, 134, 12, C.card); txt(x + 16, y + 21, t, 10.5, 1, C.gris);
        r.semanas.forEach((s, i) => { const h = s[k] / mx * 52, q = x + 16 + i * (g + 12), b = y + 110; caja(q, b - Math.max(h, 2), g, Math.max(h, 2), 4, s[k] ? ac : C.alza); if (s[k]) txt(q + g / 2, b - h - 6, miles(s[k]), 9.5, 1, C.fg, 'c'); txt(q + g / 2, y + 124, ['Días 1-7', '8-14', '15-21', '22 a fin'][i], 8.5, 0, C.tenue, 'c'); }); }); y += 154; }
    /* Fuerza */
    if (r.sube.length) { const h = r.sube.length * 26 + 36; titulo('Dónde levantas más', h); caja(M, y, A, h, 12, C.card); const c = [M + 340, M + 420, W - M - 16]; ['Antes', 'Ahora', 'Cambio'].forEach((t, i) => txt(c[i], y + 21, t, 9.5, 0, C.tenue, 'r')); txt(M + 16, y + 21, 'Ejercicio (peso máximo)', 9.5, 0, C.tenue);
      r.sube.forEach((e, i) => { const t = y + 45 + i * 26; txt(M + 16, t, corto(e[0], 265, 11.5, 0), 11.5, 0, C.fg); txt(c[0], t, dec(e[1]) + ' kg', 11, 0, C.gris, 'r'); txt(c[1], t, dec(e[2]) + ' kg', 11, 1, C.fg, 'r'); txt(c[2], t, '+' + dec(e[2] - e[1]) + ' kg', 11, 1, C.up, 'r'); }); y += h + 20; }
    /* Músculos */
    if (r.mus.length) { titulo('Músculos trabajados', 214); caja(M, y, A, 214, 12, C.card); const mx = Math.max(1, ...r.mus.map(x => x[1])), V = Object.fromEntries(r.mus.map(x => [x[0], x[1] / mx]));
      [[CU.F, M + 18, 'Frente'], [CU.B, M + 104, 'Espalda']].forEach(([L, x, n]) => { const e = .82, t = y + 12; caja(x + 50 * e - 7, t + 4 * e, 14, 18, 7, C.alza); [0, 1].forEach(m => { dibujo(CU.base, x, t, e, m, C.alza); L.forEach(([k, d]) => dibujo(d, x, t, e, m, V[k] ? mezcla(ac, '#454C59', .28 + V[k] * .72) : '#454C59')); }); txt(x + 50 * e, y + 200, n, 9, 0, C.tenue, 'c'); });
      const x = M + 216, w = W - M - 16 - x; r.mus.slice(0, 7).forEach(([k, n], i) => { const t = y + 26 + i * 25; txt(x, t, k[0].toUpperCase() + k.slice(1), 10.5, 0, C.fg); txt(x + w, t, miles(n) + (Math.round(n) === 1 ? ' serie' : ' series'), 9.5, 0, C.gris, 'r'); barra(x, t + 5, w, n / mx, ac); }); y += 234; }
    /* Cuerpo */
    if (r.cu.length) { const h = r.cu.length * 23 + 36; titulo('Tu cuerpo', h); caja(M, y, A, h, 12, C.card); const c = [M + 260, M + 380, W - M - 16]; txt(M + 16, y + 21, 'Medido por Gene', 9.5, 0, C.tenue); [r.cuF[0], r.cuF[1], r.cuF[0] ? 'Cambio' : ''].forEach((t, i) => t && txt(c[i], y + 21, t, 9.5, 0, C.tenue, 'r'));
      r.cu.forEach((e, i) => { const t = y + 44 + i * 23, u = ' ' + e[1]; txt(M + 16, t, e[0], 11.5, 0, C.fg); if (e[2] != null) { const d = Math.round((e[3] - e[2]) * 10) / 10; txt(c[0], t, dec(e[2]) + u, 11, 0, C.gris, 'r'); txt(c[2], t, d ? (d > 0 ? '+' : '') + dec(d) + u : 'Igual', 11, 0, C.gris, 'r'); } txt(c[1], t, dec(e[3]) + u, 11, 1, C.fg, 'r'); }); y += h + 20; }
    /* Medallas y meta */
    if (r.med.length || r.meta) { const L = []; if (r.med.length) L.push(['Medallas ganadas', r.med]); if (r.meta) L.push(['Tu meta', [r.meta[0]], r.meta[1]]); const w = L.length > 1 ? (A - 12) / 2 : A, h = Math.max(...L.map(l => l[1].length * 17)) + 48; cabe(h + 20);
      L.forEach(([t, S, p], i) => { const x = M + i * (w + 12); caja(x, y, w, h, 12, C.card); txt(x + 16, y + 24, t, 12.5, 1, C.fg); S.forEach((s, k) => txt(x + 16, y + 44 + k * 17, corto(s, w - 32 - (p != null ? 44 : 0), 11, 0), 11, 0, C.gris)); if (p != null) { txt(x + w - 16, y + 44, Math.floor(p) + ' %', 11.5, 1, ac, 'r'); barra(x + 16, y + 52, w - 32, p / 100, ac); } }); y += h + 20; }
    /* Sugerencias */
    if (r.sug.length) { const an = A - 74, alto = e => partir(e[1], an, 10.5, 0).length * 14.5 + 42; titulo('Sugerencias para tu próximo mes', alto(r.sug[0]));
      r.sug.forEach((e, i) => { const h = alto(e); cabe(h); caja(M, y, A, h, 12, C.card); caja(M + 16, y + 14, 24, 24, 12, ac); txt(M + 28, y + 30, String(i + 1), 11.5, 1, C.bg, 'c'); txt(M + 54, y + 24, corto(e[0], an, 12.5, 1), 12.5, 1, C.fg); parrafo(M + 54, y + 33, e[1], an, 10.5, 0, C.gris, 14.5); y += h + 8; }); y += 4; }
    /* Cierre */
    // Si no cabe, se omite: no vale una hoja casi vacía
    { const L = partir(r.cierre, A - 40, 13.5, 1), h = L.length * 18 + 36; if (y + h <= H - 44) { caja(M, y, A, h, 12, ac); L.forEach((l, i) => txt(M + 20, y + 23 + i * 18, l, 13.5, 1, C.bg)); txt(M + 20, y + h - 13, 'Gene, tu entrenadora', 10.5, 0, C.bg); } }
    P.forEach((p, i) => { o = p; txt(M, H - 30, 'Hecho con los entrenos y medidas registrados en Genefit. No sustituye una valoración médica.', 8.5, 0, C.tenue); txt(W - M, H - 30, (i + 1) + ' de ' + P.length, 8.5, 0, C.tenue, 'r'); });

    /* Armado del archivo */
    const F = n => '<< /Type /Font /Subtype /Type1 /BaseFont /' + n + ' /Encoding /WinAnsiEncoding >>', hex = t => '<FEFF' + [...t].map(c => c.charCodeAt(0).toString(16).padStart(4, '0')).join('') + '>';
    const O = ['<< /Type /Catalog /Pages 2 0 R /Lang (es-CR) >>', '<< /Type /Pages /Count ' + P.length + ' /Kids [' + P.map((_, i) => (6 + i * 2) + ' 0 R').join(' ') + '] >>', F('Helvetica'), F('Helvetica-Bold'), '<< /Title ' + hex('Evaluación mensual de ' + r.nom) + ' /Author (Genefit) >>'];
    P.forEach((p, i) => { const s = p.join('\n'); O.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' + (7 + i * 2) + ' 0 R >>', '<< /Length ' + s.length + ' >>\nstream\n' + s + '\nendstream'); });
    let d = '%PDF-1.4\n'; const pos = O.map((t, i) => { const p = d.length; d += (i + 1) + ' 0 obj\n' + t + '\nendobj\n'; return p; }), x = d.length;
    d += 'xref\n0 ' + (O.length + 1) + '\n0000000000 65535 f \n' + pos.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<< /Size ' + (O.length + 1) + ' /Root 1 0 R /Info 5 0 R >>\nstartxref\n' + x + '\n%%EOF\n';
    const B = new Array(d.length); for (let i = 0; i < d.length; i++) B[i] = d.charCodeAt(i); return B;
  }
  return { crear, CU };
})();
