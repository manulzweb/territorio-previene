#!/usr/bin/env bash
# Prueba de humo del RBAC y del soft delete contra una API en marcha.
# Uso: API=http://localhost:3000 ADMIN_EMAIL=... ADMIN_PASSWORD=... bash scripts/smoke-rbac.sh
set -u
B=${API:-http://localhost:3000}; H=(-H "Origin: ${TRUSTED_ORIGIN:-http://localhost:5173}" -H "Content-Type: application/json")
ck=$(mktemp); fail=0
check(){ if [ "$2" = "$3" ]; then echo "OK   $1"; else echo "FALLA $1 (esperado $2, obtuvo $3)"; fail=1; fi; }
check "health público" 200 "$(curl -s -o /dev/null -w '%{http_code}' $B/api/health)"
check "me sin sesión" 401 "$(curl -s -o /dev/null -w '%{http_code}' $B/api/me)"
check "registro libre deshabilitado" 400 "$(curl -s -o /dev/null -w '%{http_code}' "${H[@]}" -X POST $B/api/auth/sign-up/email -d '{"email":"libre@x.co","password":"Contrasena-Segura-9","name":"x"}')"
curl -s -c $ck "${H[@]}" -X POST $B/api/auth/sign-in/email -d "{\"email\":\"$ADMIN_EMAIL\",\"password\":\"$ADMIN_PASSWORD\"}" >/dev/null
check "admin accede a /admin/ping" 200 "$(curl -s -b $ck -o /dev/null -w '%{http_code}' $B/api/admin/ping)"
check "admin NO accede a /planificador/ping" 403 "$(curl -s -b $ck -o /dev/null -w '%{http_code}' $B/api/planificador/ping)"
check "borrado físico prohibido" 403 "$(curl -s -b $ck -o /dev/null -w '%{http_code}' "${H[@]}" -X POST $B/api/auth/admin/remove-user -d '{"userId":"x"}')"
rm -f $ck; exit $fail
