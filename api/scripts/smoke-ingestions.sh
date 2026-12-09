#!/usr/bin/env bash
# Uploads the sample, checks the 915→910 funnel, publishes the edition and checks that risk was computed
# (publish hook -> RiskService.computeIngestion) and the risk routes answer. Needs a running API with the pipeline.
# Usage: API=... ADMIN_EMAIL=... ADMIN_PASSWORD=... SAMPLE_DIR=/path/to/sample bash scripts/smoke-ingestions.sh
set -eu
B=${API:-http://localhost:3000}; S=${SAMPLE_DIR:?set SAMPLE_DIR}; ck=$(mktemp)
O=(-H "Origin: ${TRUSTED_ORIGIN:-http://localhost:5173}")
J=(-H "Content-Type: application/json")
curl -s -c $ck "${O[@]}" "${J[@]}" -X POST $B/api/auth/sign-in/email -d "{\"email\":\"$ADMIN_EMAIL\",\"password\":\"$ADMIN_PASSWORD\"}" >/dev/null
R=$(curl -s -b $ck "${O[@]}" -F properties=@$S/inmuebles.csv -F households=@$S/hogares.csv -F zones=@$S/zonas_amenaza.geojson $B/api/ingestions)
ID=$(python3 - "$R" <<'PY'
import json,sys
d=json.loads(sys.argv[1]); r=d["report"]["summary"]
assert d["status"]=="in_review", d
assert (r["propertiesReceived"],r["propertiesValid"],r["duplicates"],r["coordinatesCorrected"],r["neighborhoodsNormalized"],r["blanksHandled"])==(915,910,5,3,6,37), r
print(d["id"])
PY
)
echo "OK funnel 915→910 $ID"
P=$(curl -s -b $ck "${O[@]}" "${J[@]}" -X POST $B/api/ingestions/$ID/publish -d '{"confirm":true}')
python3 - "$P" <<'PY'
import json,sys
d=json.loads(sys.argv[1])
assert d["status"]=="published", d
assert d["risk"]["status"]=="computed", d["risk"]
s=d["risk"]["summary"]; print("OK published; risk", s["propertyCount"], s["propertiesByLevel"])
PY
L=$(curl -s -b $ck "${O[@]}" "$B/api/properties?level=critical&limit=3")
python3 - "$L" <<'PY'
import json,sys
d=json.loads(sys.argv[1]); assert d["type"]=="FeatureCollection" and d["total"]>0, d
print("OK GET /properties?level=critical total", d["total"])
PY
rm -f $ck
