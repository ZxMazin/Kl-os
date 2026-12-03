#!/usr/bin/env bash
# Vérification d'e-mail et mot de passe oublié (pilote « log »), puis envoi SMTP vers un faux serveur.
# Usage : bash scripts/test-mail.sh
set -euo pipefail
DIR=$(cd "$(dirname "$0")/.." && pwd)
TMP=$(mktemp -d)
PORT=8766
SMTP_PORT=2526
cat > "$TMP/config.php" <<PHP
<?php return ['db' => ['driver' => 'sqlite', 'path' => '$TMP/t.sqlite'],
  'mail' => ['driver' => 'log', 'from' => 'noreply@test.ch', 'log_file' => '$TMP/mail.log'],
  'site_url' => 'https://kleos.test/'];
PHP
KLEOS_CONFIG="$TMP/config.php" php -S 127.0.0.1:$PORT -t "$DIR" >"$TMP/log" 2>&1 &
PID=$!
trap 'kill $PID ${SPID:-} 2>/dev/null; rm -rf "$TMP"' EXIT
sleep 0.6
U="http://127.0.0.1:$PORT/api/index.php?r="
pass=0; fail=0
check() { if echo "$3" | grep -q -- "$2"; then pass=$((pass+1)); else fail=$((fail+1)); echo "ÉCHEC $1 : $3"; fi; }
j() { curl -s -X "$1" "$U$2" -H 'Content-Type: application/json' -H 'X-Kleos-Lang: fr' ${3:+-H "Authorization: Bearer $3"} ${4:+-d "$4"}; }
tok() { php -r 'echo json_decode(stream_get_contents(STDIN))->token ?? "";'; }
lastcode() { grep -oiE 'code[^0-9]*[0-9]{6}' "$TMP/mail.log" | tail -1 | grep -oE '[0-9]{6}'; }

check health '"emailVerification":true' "$(j GET health)"
# 1er compte = admin : jamais bloqué par la vérification
RA=$(j POST auth/register '' '{"username":"chef","password":"motdepasse1","email":"chef@test.ch"}')
TA=$(echo "$RA" | tok)
check "admin non vérifié mais pas bloqué" '"data"' "$(j GET progress "$TA")"
check "admin : test d'envoi" '"ok":true' "$(j POST admin/test-mail "$TA" '{"to":"chef@test.ch"}')"
check "admin : test e-mail accentué" 'xn--klos-cpa.org' "$(j POST admin/test-mail "$TA" '{"to":"x@kléos.org"}')"
check "email obligatoire" 'e-mail est nécessaire' "$(j POST auth/register '' '{"username":"lea","password":"motdepasse1"}')"
R=$(j POST auth/register '' '{"username":"lea","password":"motdepasse1","email":"lea@test.ch","displayName":"Léa"}')
check "élève = user" '"role":"user"' "$R"
check "inscription non vérifiée" '"emailVerified":false' "$R"
T=$(echo "$R" | tok)
check "e-mail envoyé" 'lea@test.ch' "$(cat "$TMP/mail.log")"
check "lien dans l'e-mail" 'https://kleos.test/api/index.php?r=auth/verify-link' "$(cat "$TMP/mail.log")"
check "doublon e-mail" 'déjà utilisée' "$(j POST auth/register '' '{"username":"lea2","password":"motdepasse1","email":"LEA@test.ch"}')"
check "bloqué avant vérif" 'Vérifie' "$(j GET progress "$T")"
check "me autorisé" '"username":"lea"' "$(j GET me "$T")"
check "mauvais code" 'Code incorrect' "$(j POST auth/verify "$T" '{"code":"000000"}')"
check "renvoi" '"ok":true' "$(j POST auth/resend "$T")"
C=$(lastcode)
check "bon code" '"emailVerified":true' "$(j POST auth/verify "$T" "{\"code\":\"$C\"}")"
check "débloqué" '"data"' "$(j GET progress "$T")"
# lien de vérification (2e compte)
R=$(curl -s -X POST "${U}auth/register" -H 'Content-Type: application/json' -H 'X-Kleos-Lang: de' -d '{"username":"tom","password":"motdepasse1","email":"tom@test.ch"}')
T2=$(echo "$R" | tok)
check "e-mail en allemand" 'Dein Kléos-Code' "$(cat "$TMP/mail.log")"
LINK=$(grep -oE 'https://kleos.test/api/index.php\?r=auth/verify-link[^ ]+' "$TMP/mail.log" | tail -1 | sed 's#https://kleos.test/#http://127.0.0.1:'$PORT'/#')
check "lien → redirection" 'verifie=1' "$(curl -s -o /dev/null -w '%{redirect_url}' "$LINK")"
check "vérifié par lien" '"emailVerified":true' "$(j GET me "$T2")"
check "lien réutilisé" 'verifie=0' "$(curl -s -o /dev/null -w '%{redirect_url}' "$LINK")"
# changement d'e-mail → nouvelle vérification
check "changer e-mail" '"emailVerified":false' "$(j PUT me "$T2" '{"email":"tom2@test.ch"}')"
check "re-bloqué" 'Vérifie' "$(j GET leaderboard "$T2")"
# mot de passe oublié
check "oublié (inconnu)" '"ok":true' "$(j POST auth/forgot '' '{"username":"personne"}')"
check "oublié" '"ok":true' "$(j POST auth/forgot '' '{"username":"lea@test.ch"}')"
C=$(lastcode)
check "reset mauvais code" 'Code incorrect' "$(j POST auth/reset '' '{"username":"lea","code":"111111","password":"nouveaumdp1"}')"
check "reset mdp court" '8 caractères' "$(j POST auth/reset '' "{\"username\":\"lea\",\"code\":\"$C\",\"password\":\"court\"}")"
check "reset ok" '"token"' "$(j POST auth/reset '' "{\"username\":\"lea\",\"code\":\"$C\",\"password\":\"nouveaumdp1\"}")"
check "ancien jeton révoqué" 'Connecte-toi' "$(j GET me "$T")"
check "code à usage unique" 'expiré' "$(j POST auth/reset '' "{\"username\":\"lea\",\"code\":\"$C\",\"password\":\"autremdp12\"}")"
# --- double authentification par e-mail (nouvel appareil) ---
R=$(j POST auth/login '' '{"username":"lea","password":"nouveaumdp1"}')
check "2FA demandée" '"twoFactor":true' "$R"
check "2FA pas de jeton" 'masqué' "$(echo "$R" | grep -q '"token"' && echo jeton || echo masqué)"
check "2FA e-mail masqué" 'l•••@test.ch' "$R"
TK=$(echo "$R" | php -r 'echo json_decode(stream_get_contents(STDIN))->ticket ?? "";')
check "2FA e-mail envoyé" 'Code de connexion\|code de connexion' "$(tail -c 2000 "$TMP/mail.log")"
check "2FA mauvais code" 'Code incorrect' "$(j POST auth/login-verify '' "{\"ticket\":\"$TK\",\"code\":\"000000\"}")"
check "2FA ticket invalide" 'expirée' "$(j POST auth/login-verify '' '{"ticket":"abc","code":"123456"}')"
C=$(lastcode)
R=$(j POST auth/login-verify '' "{\"ticket\":\"$TK\",\"code\":\"$C\",\"remember\":true}")
check "2FA bon code" '"token"' "$R"
DEV=$(echo "$R" | php -r 'echo json_decode(stream_get_contents(STDIN))->device ?? "";')
T=$(echo "$R" | tok)
check "2FA appareil mémorisé" '"token"' "$(j POST auth/login '' "{\"username\":\"lea\",\"password\":\"nouveaumdp1\",\"devices\":[\"$DEV\"]}")"
check "2FA appareil d'un autre" '"twoFactor":true' "$(j POST auth/login '' "{\"username\":\"tom\",\"password\":\"motdepasse1\",\"devices\":[\"$DEV\"]}")"
check "2FA liste appareils" '"items":\[{' "$(j GET me/devices "$T")"
check "2FA désactiver sans mdp" 'incorrect' "$(j POST me/two-factor "$T" '{"enabled":false,"password":"faux"}')"
check "2FA désactiver" '"twoFactor":false' "$(j POST me/two-factor "$T" '{"enabled":false,"password":"nouveaumdp1"}')"
check "login sans 2FA" '"token"' "$(j POST auth/login '' '{"username":"lea","password":"nouveaumdp1"}')"
check "2FA réactiver" '"twoFactor":true' "$(j POST me/two-factor "$T" '{"enabled":true}')"
check "appareils oubliés" '"items":\[\]' "$(j GET me/devices "$T")"

# --- SMTP : faux serveur qui enregistre la conversation ---
python3 - "$SMTP_PORT" "$TMP/smtp.txt" <<'PY' &
import socket, sys
port, out = int(sys.argv[1]), sys.argv[2]
s = socket.socket(); s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1); s.bind(('127.0.0.1', port)); s.listen(1)
c, _ = s.accept(); f = c.makefile('rb'); log = open(out, 'w')
def send(x): c.sendall((x + '\r\n').encode())
send('220 fake ESMTP')
data = False
while True:
    line = f.readline()
    if not line: break
    t = line.decode(errors='replace').rstrip('\r\n'); log.write(t + '\n'); log.flush()
    if data:
        if t == '.': data = False; send('250 queued')
        continue
    u = t.upper()
    if u.startswith('EHLO'): send('250-fake'); send('250 AUTH LOGIN')
    elif u == 'AUTH LOGIN': send('334 VXNlcm5hbWU6')
    elif u.startswith('MAIL') or u.startswith('RCPT'): send('250 ok')
    elif u == 'DATA': data = True; send('354 go')
    elif u == 'QUIT': send('221 bye'); break
    elif t and not u.startswith(('EHLO',)) and log.tell() < 400: send('334 UGFzc3dvcmQ6' if 'AUTH' in open(out).read().upper().split('\n')[-3] else '235 ok')
    else: send('235 ok')
c.close()
PY
SPID=$!
sleep 0.4
cat > "$TMP/smtp.php" <<PHP
<?php
putenv('KLEOS_CONFIG=$TMP/smtpcfg.php');
file_put_contents('$TMP/smtpcfg.php', "<?php return ['mail' => ['driver' => 'smtp', 'from' => 'noreply@test.ch', 'smtp_host' => '127.0.0.1', 'smtp_port' => $SMTP_PORT, 'smtp_secure' => 'none', 'smtp_user' => 'noreply@test.ch', 'smtp_pass' => 'secret']];");
require '$DIR/api/lib.php';
send_mail('eleve@test.ch', 'Ton code Kléos : 123456', "Ligne\n.commence par un point", '<p>html</p>');
echo "SMTP-OK";
PHP
check "envoi SMTP" 'SMTP-OK' "$(php "$TMP/smtp.php" 2>&1)"
sleep 0.2
check "SMTP RCPT" 'RCPT TO:<eleve@test.ch>' "$(cat "$TMP/smtp.txt")"
check "SMTP sujet encodé" 'Subject: =?UTF-8?B?' "$(cat "$TMP/smtp.txt")"
check "SMTP auth" "$(printf 'noreply@test.ch' | base64)" "$(cat "$TMP/smtp.txt")"

# --- SMTP : serveur qui refuse l'identifiant xn--… et accepte la forme accentuée ---
SMTP_PORT2=2527
python3 - "$SMTP_PORT2" "$TMP/smtp2.txt" <<'PY' &
import socket, sys, base64
port, out = int(sys.argv[1]), sys.argv[2]
s = socket.socket(); s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1); s.bind(('127.0.0.1', port)); s.listen(1)
c, _ = s.accept(); f = c.makefile('rb'); log = open(out, 'w')
def send(x): c.sendall((x + '\r\n').encode())
send('220 fake'); state = None; user = None; data = False
while True:
    line = f.readline()
    if not line: break
    t = line.decode(errors='replace').rstrip('\r\n'); log.write(t + '\n'); log.flush()
    if data:
        if t == '.': data = False; send('250 queued')
        continue
    u = t.upper()
    if state == 'user': user = base64.b64decode(t).decode(); state = 'pass'; send('334 UGFzc3dvcmQ6'); continue
    if state == 'pass':
        state = None
        if user.startswith('noreply@kl\u00e9os'): send('235 ok')
        else: send('535 bad credentials')
        continue
    if u.startswith('EHLO'): send('250-fake'); send('250 AUTH LOGIN')
    elif u == 'AUTH LOGIN': state = 'user'; send('334 VXNlcm5hbWU6')
    elif u == 'RSET': send('250 ok')
    elif u.startswith('MAIL') or u.startswith('RCPT'): send('250 ok')
    elif u == 'DATA': data = True; send('354 go')
    elif u == 'QUIT': send('221 bye'); break
    else: send('500 ?')
c.close()
PY
SPID2=$!
sleep 0.4
cat > "$TMP/smtp2.php" <<PHP
<?php
putenv('KLEOS_CONFIG=$TMP/smtpcfg2.php');
file_put_contents('$TMP/smtpcfg2.php', "<?php return ['mail' => ['driver' => 'smtp', 'from' => 'noreply@kléos.org', 'smtp_host' => '127.0.0.1', 'smtp_port' => $SMTP_PORT2, 'smtp_secure' => 'none', 'smtp_user' => 'noreply@kléos.org', 'smtp_pass' => 'secret']];");
require '$DIR/api/lib.php';
send_mail('eleve@test.ch', 'Test', 'x', '<p>x</p>');
echo "SMTP2-OK\n"; echo implode("\n", smtp_log());
PHP
R2=$(php "$TMP/smtp2.php" 2>&1)
check "SMTP repli identifiant accentué" 'SMTP2-OK' "$R2"
check "SMTP mot de passe masqué" 'mot de passe masqué' "$R2"
if echo "$R2" | grep -q secret; then fail=$((fail+1)); echo "ÉCHEC : mot de passe visible dans le journal"; else pass=$((pass+1)); fi
kill $SPID2 2>/dev/null || true

echo "E-mails : $pass réussis, $fail échoués"
[ $fail -eq 0 ]
