#!/usr/bin/env bash
# Carga el sample, publica la edición y comprueba el embudo 915→910. Requiere API en marcha y Python con el pipeline.
# Uso: API=... ADMIN_EMAIL=... ADMIN_PASSWORD=... SAMPLE_DIR=/ruta/al/sample bash scripts/smoke-ingestas.sh
set -eu
B=${API:-http://localhost:3000}; S=${SAMPLE_DIR:?defina SAMPLE_DIR}; ck=$(mktemp)
O=(-H "Origin: ${TRUSTED_ORIGIN:-http://localhost:5173}")
curl -s -c $ck "${O[@]}" -H "Content-Type: application/json" -X POST $B/api/auth/sign-in/email -d "{\"email\":\"$ADMIN_EMAIL\",\"password\":\"$ADMIN_PASSWORD\"}" >/dev/null
R=$(curl -s -b $ck "${O[@]}" -F inmuebles=@$S/inmuebles.csv -F hogares=@$S/hogares.csv -F zonas=@$S/zonas_amenaza.geojson $B/api/ingestas)
python3 - "$R" <<'PY'
import json,sys
d=json.loads(sys.argv[1]); r=d["reporte"]["resumen"]
assert d["estado"]=="en_revision", d
assert (r["inmuebles_recibidos"],r["inmuebles_validos"],r["duplicados"],r["coordenadas_corregidas"],r["barrios_normalizados"],r["vacios_tratados"])==(915,910,5,3,6,37), r
print("OK embudo 915→910", d["id"])
PY
rm -f $ck
