#!/usr/bin/env bash
# Corre todas las pruebas de Genefit contra los emuladores de Firebase (no toca la base real).
# Requisitos: Node 18+ y Java 11+.   Uso:  bash pruebas/correr.sh
set -e
AQUI="$(cd "$(dirname "$0")" && pwd)"; RAIZ="$(dirname "$AQUI")"
cd "$AQUI"
[ -d node_modules ] || npm install --no-audit --no-fund
# Copia de la app conectada a los emuladores
SITIO="$(mktemp -d)"
cp -r "$RAIZ"/{index.html,ganancias.html,icons,manifest.webmanifest,sw.js,anim3d.js,reporte-pdf.js,vendor,ejercicios3d,portada} "$SITIO"/
for PAGINA in index.html ganancias.html; do python3 - "$SITIO/$PAGINA" <<'PY'
import re, sys; p = sys.argv[1]; s = open(p, encoding='utf-8').read()
a = "S.auth=firebase.auth();S.db=firebase.firestore();"
assert a in s, 'no encontré la conexión a Firebase en ' + p
s = s.replace(a, a + "S.auth.useEmulator('http://127.0.0.1:9099');S.db.settings({experimentalForceLongPolling:true,experimentalAutoDetectLongPolling:false,merge:true});S.db.useEmulator('127.0.0.1',8080);")
s = re.sub(r"const AVISOS_URL='[^']*'", "const AVISOS_URL='https://script.google.com/prueba'", s) # las pruebas nunca mandan correos
s = re.sub(r"const LLAVE_AVISOS='[^']*'", "const LLAVE_AVISOS='BPrueba0'", s)
s = s.replace("</head>", "<style>.firebase-emulator-warning{display:none!important}</style></head>")
s = s.replace("connect-src 'self'", "connect-src 'self' http://127.0.0.1:9099 http://127.0.0.1:8080")
open(p, 'w', encoding='utf-8').write(s)
PY
done
python3 -m http.server 8766 --directory "$SITIO" >/dev/null 2>&1 & SERVIDOR=$!
trap 'kill $SERVIDOR 2>/dev/null; rm -rf "$SITIO"' EXIT
cp ../firestore.rules ./firestore.rules
cat > firebase.json <<JSON
{"firestore":{"rules":"firestore.rules"},
 "emulators":{"firestore":{"port":8080,"host":"127.0.0.1"},"auth":{"port":9099,"host":"127.0.0.1"},"ui":{"enabled":false},"hub":{"host":"127.0.0.1"},"logging":{"host":"127.0.0.1"}}}
JSON
# Cada recorrido empieza con la base vacía: si no, el coach de una prueba estorba en la siguiente.
correr() { npx firebase emulators:exec --only firestore,auth --project genefit-test "$1" 2>&1 \
  | grep -vE "MetadataLookup|trace-warnings|^i  |^⚠|^✔|GrpcConnection|^\s*$|for '(create|update|delete|get|list)'|No matching allow|PERMISSION_DENIED"; return "${PIPESTATUS[0]}"; }
FALLO=0
for PRUEBA in "${@:-reglas.test.mjs firestore.rules}" ; do correr "node $PRUEBA" || FALLO=1; done
if [ $# -eq 0 ]; then for PRUEBA in ganancias clave correo recordatorios horas avisos app cliente sesiones dias calificacion meta medallas peso datos-raros reportes; do correr "node $PRUEBA.test.mjs" || FALLO=1; done; fi
exit $FALLO
