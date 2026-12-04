#!/usr/bin/env bash
# Test de bout en bout de l'API avec SQLite (php -S). Usage : bash scripts/test-api.sh
set -euo pipefail
DIR=$(cd "$(dirname "$0")/.." && pwd)
TMP=$(mktemp -d)
cat > "$TMP/config.php" <<PHP
<?php return ['db' => ['driver' => 'sqlite', 'path' => '$TMP/t.sqlite'], 'invite_code' => ''];
PHP
PORT=8765
KLEOS_CONFIG="$TMP/config.php" php -S 127.0.0.1:$PORT -t "$DIR" >"$TMP/log" 2>&1 &
PID=$!
trap 'kill $PID 2>/dev/null; rm -rf "$TMP"' EXIT
sleep 0.6
U="http://127.0.0.1:$PORT/api/index.php?r="
pass=0; fail=0
check() { # nom, attendu (grep), réponse
  if echo "$3" | grep -q -- "$2"; then pass=$((pass+1)); else fail=$((fail+1)); echo "ÉCHEC $1 : $3"; fi
}
j() { curl -s -X "$1" "$U$2" -H 'Content-Type: application/json' -H 'X-Kleos-Lang: fr' ${3:+-H "Authorization: Bearer $3"} ${4:+-d "$4"}; }
check health '"ok":true' "$(j GET health)"
R=$(j POST auth/register '' '{"username":"Admin","password":"motdepasse1","displayName":"Admin"}')
check "1er = admin" '"role":"admin"' "$R"
TA=$(echo "$R" | php -r 'echo json_decode(stream_get_contents(STDIN))->token;')
R=$(j POST auth/register '' '{"username":"lea","password":"motdepasse2","displayName":"Léa"}')
check "2e = user" '"role":"user"' "$R"
TL=$(echo "$R" | php -r 'echo json_decode(stream_get_contents(STDIN))->token;')
check "doublon" 'déjà pris' "$(j POST auth/register '' '{"username":"lea","password":"motdepasse2"}')"
check "message en allemand" 'schon vergeben' "$(curl -s -X POST "${U}auth/register" -H 'Content-Type: application/json' -H 'X-Kleos-Lang: de' -d '{"username":"lea","password":"motdepasse2"}')"
check "allemand par défaut" 'schon vergeben' "$(curl -s -X POST "${U}auth/register" -H 'Content-Type: application/json' -d '{"username":"lea","password":"motdepasse2"}')"
check "mdp court" '8 caractères' "$(j POST auth/register '' '{"username":"bob","password":"123"}')"
check "login faux" 'incorrect' "$(j POST auth/login '' '{"username":"lea","password":"faux12345"}')"
check "login ok" '"token"' "$(j POST auth/login '' '{"username":"LEA","password":"motdepasse2"}')"
check "me" '"username":"lea"' "$(j GET me "$TL")"
check "sans jeton" 'Connecte-toi' "$(j GET me)"
WEEK=$(php -r 'date_default_timezone_set("Europe/Zurich"); echo date("o-\\WW");')
check "progress put" '"updatedAt"' "$(j PUT progress "$TL" "{\"data\":\"{\\\"app\\\":\\\"kleos\\\",\\\"x\\\":1}\",\"stats\":{\"xpTotal\":500,\"xpWeek\":120,\"weekId\":\"$WEEK\",\"cefr\":\"B1\",\"cefrPct\":40,\"streak\":3}}")"
check "progress get" 'kleos' "$(j GET progress "$TL")"
check "progress invalide" 'invalide' "$(j PUT progress "$TL" '{"data":"{\"app\":\"autre\"}"}')"
j PUT stats "$TA" "{\"stats\":{\"xpTotal\":80,\"xpWeek\":80,\"weekId\":\"$WEEK\",\"cefr\":\"A2\"}}" >/dev/null
LB=$(j GET leaderboard "$TA")
check "classement ordre" '"rank":1,"id":2' "$LB"
check "admin masqué" '"me":null' "$LB"
check "admin absent" '"total":1' "$LB"
check "classement moi" '"me":{"rank":1' "$(j GET leaderboard "$TL")"
check "user pas admin" 'Réservé' "$(j GET admin/users "$TL")"
check "admin users" '"username":"lea"' "$(j GET admin/users "$TA")"
check "admin stats" '"users":2' "$(j GET admin/stats "$TA")"
check "ia non configurée (santé)" '"ai":false' "$(j GET health)"
check "ia non configurée" "pas configurée" "$(j POST ai/correct "$TL" '{"subject":"en","text":"This is a short text for testing purpose only."}')"
check "ia sans jeton" 'Connecte-toi' "$(j POST ai/correct '' '{"subject":"en","text":"x"}')"
check "discussion non configurée" "pas configurée" "$(j POST ai/chat "$TL" '{"subject":"de","messages":[{"role":"user","text":"Hallo"}]}')"
check "discussion sans jeton" 'Connecte-toi' "$(j POST ai/chat '' '{"subject":"de"}')"
check "annonce" '"ok":true' "$(j POST admin/announce "$TA" '{"title":"Bienvenue","body":"Test"}')"
check "annonces lues" 'Bienvenue' "$(j GET announcements "$TL")"
R=$(j POST admin/user "$TA" '{"id":2,"action":"reset_password"}')
check "reset mdp" '"password"' "$R"
NP=$(echo "$R" | php -r 'echo json_decode(stream_get_contents(STDIN))->password;')
check "ancien jeton révoqué" 'Connecte-toi' "$(j GET me "$TL")"
check "login nouveau mdp" '"token"' "$(j POST auth/login '' "{\"username\":\"lea\",\"password\":\"$NP\"}")"
check "désactiver" '"ok":true' "$(j POST admin/user "$TA" '{"id":2,"action":"disable"}')"
check "login désactivé" 'désactivé' "$(j POST auth/login '' "{\"username\":\"lea\",\"password\":\"$NP\"}")"
check "pas soi-même" 'propre' "$(j POST admin/user "$TA" '{"id":1,"action":"delete"}')"
check "supprimer" '"ok":true' "$(j POST admin/user "$TA" '{"id":2,"action":"delete"}')"
check "profil" '"displayName":"Chef"' "$(j PUT me "$TA" '{"displayName":"Chef","avatar":"🦉"}')"
check "en-tête secours" '"username":"admin"' "$(curl -s "${U}me" -H "X-Kleos-Token: $TA")"
check "logout" '"ok":true' "$(j POST auth/logout "$TA")"
check "après logout" 'Connecte-toi' "$(j GET me "$TA")"
echo "API : $pass réussis, $fail échoués"
[ $fail -eq 0 ]
