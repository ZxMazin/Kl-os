#!/usr/bin/env bash
# Test de la correction et de la discussion par IA avec un faux serveur Anthropic. Usage : bash scripts/test-ai.sh
set -euo pipefail
DIR=$(cd "$(dirname "$0")/.." && pwd)
TMP=$(mktemp -d)
PORT=8767; MOCK=8768
cat > "$TMP/config.php" <<PHP
<?php return ['db' => ['driver' => 'sqlite', 'path' => '$TMP/t.sqlite'], 'ai' => ['api_key' => 'sk-ant-test', 'base_url' => 'http://127.0.0.1:$MOCK']];
PHP
php -S 127.0.0.1:$MOCK "$DIR/scripts/mock-anthropic.php" >"$TMP/mock.log" 2>&1 &
P1=$!
KLEOS_CONFIG="$TMP/config.php" php -S 127.0.0.1:$PORT -t "$DIR" >"$TMP/log" 2>&1 &
P2=$!
trap 'kill $P1 $P2 2>/dev/null; rm -rf "$TMP"; rm -f "$DIR/api/data/ai-errors.log"' EXIT
sleep 0.6
U="http://127.0.0.1:$PORT/api/index.php?r="
pass=0; fail=0
check() { if echo "$3" | grep -q -- "$2"; then pass=$((pass+1)); else fail=$((fail+1)); echo "ÉCHEC $1 : $3"; fi; }
j() { curl -s -X "$1" "$U$2" -H 'Content-Type: application/json' -H 'X-Kleos-Lang: fr' ${3:+-H "Authorization: Bearer $3"} ${4:+-d "$4"}; }
TA=$(j POST auth/register '' '{"username":"admin","password":"motdepasse1"}' | php -r 'echo json_decode(stream_get_contents(STDIN))->token;')
TL=$(j POST auth/register '' '{"username":"lea","password":"motdepasse2"}' | php -r 'echo json_decode(stream_get_contents(STDIN))->token;')
EN='I think that the Party controls people because they have no freedom and they are always watched.'
DE='Ich denke, dass die Partei die Menschen kontrolliert, weil sie keine Freiheit haben und immer überwacht werden.'
FR='Je pense que le Parti contrôle les gens parce qu’ils n’ont pas de liberté et qu’ils sont toujours surveillés.'
check "santé ia" '"ai":true' "$(j GET health)"
check "correction" '"note":4.5' "$(j POST ai/correct "$TL" "{\"subject\":\"en\",\"text\":\"$EN\"}")"
check "texte corrigé reconstruit" '"version_corrigee":"I think' "$(j POST ai/correct "$TL" "{\"subject\":\"en\",\"text\":\"$EN\"}")"
check "allemand en anglais" 'semble écrit en allemand' "$(j POST ai/correct "$TL" "{\"subject\":\"en\",\"text\":\"$DE\"}")"
check "allemand en français" 'semble écrit en allemand' "$(j POST ai/correct "$TL" "{\"subject\":\"fr\",\"text\":\"$DE\"}")"
check "français en allemand" 'semble écrit en français' "$(j POST ai/correct "$TL" "{\"subject\":\"de\",\"text\":\"$FR\"}")"
check "notes en français (allemand)" '"note"' "$(j POST ai/correct "$TL" "{\"subject\":\"de\",\"kind\":\"commentaire\",\"text\":\"$FR\"}")"
check "discussion" 'Why do you think' "$(j POST ai/chat "$TL" "{\"subject\":\"en\",\"messages\":[{\"role\":\"assistant\",\"text\":\"Hello!\"},{\"role\":\"user\",\"text\":\"$EN\"}]}")"
check "discussion en allemand" 'semble écrit en allemand' "$(j POST ai/chat "$TL" "{\"subject\":\"en\",\"messages\":[{\"role\":\"user\",\"text\":\"$DE\"}]}")"
check "bilan" '"note"' "$(j POST ai/chat "$TL" "{\"subject\":\"en\",\"mode\":\"bilan\",\"messages\":[{\"role\":\"user\",\"text\":\"$EN\"}]}")"
check "plus de crédit" 'plus de crédit' "$(j POST ai/correct "$TL" "{\"subject\":\"en\",\"text\":\"$EN PLUS-DE-CREDIT\"}")"
check "détail réservé à l'admin" 'credit balance' "$(j POST ai/correct "$TA" "{\"subject\":\"en\",\"text\":\"$EN PLUS-DE-CREDIT\"}")"
check "surcharge" 'surchargé' "$(j POST ai/correct "$TL" "{\"subject\":\"en\",\"text\":\"$EN SURCHARGE\"}")"
check "journal" 'credit balance' "$(cat "$DIR/api/data/ai-errors.log")"
check "test admin" '"ok":true' "$(j POST admin/test-ai "$TA" '{}')"
check "test admin réservé" 'Réservé' "$(j POST admin/test-ai "$TL" '{}')"
echo "IA : $pass réussis, $fail échoués"
[ $fail -eq 0 ]
