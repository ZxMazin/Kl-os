<?php
declare(strict_types=1);
require __DIR__ . '/lib.php';
require __DIR__ . '/ai.php';

// API Kléos — routes appelées par l'app : api/index.php?r=auth/login
$cfg = config();
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($cfg['dev_origin'] && $origin === $cfg['dev_origin']) {
    header("Access-Control-Allow-Origin: $origin");
    header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Kleos-Token, X-Kleos-Lang');
    header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
}
header('X-Content-Type-Options: nosniff');
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method === 'OPTIONS') { http_response_code(204); exit; }

$route = trim((string)($_GET['r'] ?? ''), '/');

// Lien de vérification reçu par e-mail : vérifie puis renvoie vers l'app.
if ($route === 'auth/verify-link') {
    $ok = false;
    try {
        $uid = (int)($_GET['u'] ?? 0);
        $t = (string)($_GET['t'] ?? '');
        $q = db()->prepare("SELECT * FROM email_codes WHERE user_id = ? AND purpose = 'verify'");
        $q->execute([$uid]);
        $row = $q->fetch();
        if ($row && (int)$row['expires_at'] > time() && preg_match('/^[a-f0-9]{48}$/', $t) && hash_equals($row['link_hash'], hash('sha256', $t))) {
            db()->prepare('UPDATE users SET email_verified = 1 WHERE id = ?')->execute([$uid]);
            db()->prepare("DELETE FROM email_codes WHERE user_id = ? AND purpose = 'verify'")->execute([$uid]);
            $ok = true;
        }
    } catch (Throwable $e) {
        error_log('[kleos] ' . $e);
    }
    header('Location: ' . site_url() . '#/?verifie=' . ($ok ? '1' : '0'), true, 302);
    exit;
}

// Erreur fatale (ex. temps d'exécution dépassé) : renvoyer quand même du JSON lisible par l'app
register_shutdown_function(function () {
    $e = error_get_last();
    if (!$e || !in_array($e['type'], [E_ERROR, E_CORE_ERROR, E_COMPILE_ERROR, E_USER_ERROR], true) || headers_sent()) return;
    if (str_starts_with((string)($_GET['r'] ?? ''), 'ai/') && function_exists('ai_log')) ai_log('erreur fatale : ' . mb_substr((string)$e['message'], 0, 300));
    $slow = str_contains((string)$e['message'], 'Maximum execution time');
    send(500, ['error' => $slow
        ? msg("Le serveur a mis trop de temps (limite de l'hébergeur). Réessaie, ou avec un texte plus court.", 'Der Server hat zu lange gebraucht. Versuch es nochmal oder mit einem kürzeren Text.')
        : msg('Erreur du serveur.', 'Serverfehler.')]);
});

try {
    $out = route($method, $route);
    send(200, $out);
} catch (HttpError $e) {
    send($e->status, ['error' => $e->getMessage()]);
} catch (Throwable $e) {
    error_log('[kleos] ' . $e);
    send(500, ['error' => msg('Erreur du serveur.', 'Serverfehler.')]);
}

function route(string $m, string $r): array {
    switch ("$m $r") {
        case 'GET health':
            db();
            return ['ok' => true, 'time' => time(), 'week' => week_id(), 'emailVerification' => verification_required(), 'mail' => mail_enabled(), 'twoFactor' => mail_enabled() && (bool)config()['two_factor'], 'ai' => ai_enabled()];

        // ---------- Comptes ----------
        case 'POST auth/register': return register();
        case 'POST auth/login': return login();
        case 'POST auth/login-verify': return login_verify();
        case 'POST auth/login-resend': return login_resend();
        case 'GET me/devices': return my_devices();
        case 'POST me/devices-revoke': return revoke_devices();
        case 'POST me/two-factor': return set_two_factor();
        case 'POST auth/logout':
            $t = bearer();
            if ($t) db()->prepare('DELETE FROM sessions WHERE token_hash = ?')->execute([hash('sha256', $t)]);
            return ['ok' => true];
        case 'POST auth/verify':
            $u = current_user();
            if ((int)$u['email_verified']) return ['user' => public_user($u)];
            rate_limit('verify:' . $u['id'], 10, 900);
            if (!check_code((int)$u['id'], 'verify', (string)(body()['code'] ?? ''))) fail(400, msg('Code incorrect.', 'Falscher Code.'));
            db()->prepare('UPDATE users SET email_verified = 1 WHERE id = ?')->execute([$u['id']]);
            $u['email_verified'] = 1;
            return ['user' => public_user($u)];
        case 'POST auth/resend':
            $u = current_user();
            if ((int)$u['email_verified']) return ['ok' => true, 'already' => true];
            rate_limit('resend:' . $u['id'], 5, 3600);
            send_code($u, 'verify');
            return ['ok' => true];
        case 'POST auth/forgot': return forgot();
        case 'POST auth/reset': return reset_password();
        case 'GET me':
            $u = current_user();
            return ['user' => public_user($u)];
        case 'PUT me': return update_me();
        case 'DELETE me':
            $u = current_user();
            $b = body();
            if (!password_verify((string)($b['password'] ?? ''), $u['pass_hash'])) fail(403, msg('Mot de passe incorrect.', 'Falsches Passwort.'));
            delete_user((int)$u['id']);
            return ['ok' => true];

        // ---------- Progression ----------
        case 'GET progress':
            $u = verified_user();
            $q = db()->prepare('SELECT data, updated_at FROM progress WHERE user_id = ?');
            $q->execute([$u['id']]);
            $p = $q->fetch();
            return $p ? ['data' => $p['data'], 'updatedAt' => (int)$p['updated_at']] : ['data' => null, 'updatedAt' => 0];
        case 'PUT progress': return save_progress();
        case 'PUT stats':
            $u = verified_user();
            save_stats((int)$u['id'], body()['stats'] ?? []);
            return ['ok' => true];

        // ---------- Classement ----------
        case 'GET leaderboard': return leaderboard();
        case 'POST ai/correct': return ai_correct();
        case 'POST ai/chat': return ai_chat();

        // ---------- Annonces / notifications ----------
        case 'GET announcements':
            verified_user();
            $since = (int)($_GET['since'] ?? 0);
            $q = db()->prepare('SELECT id, title, body, created_at FROM announcements WHERE created_at > ? ORDER BY created_at DESC LIMIT 20');
            $q->execute([intdiv($since, 1000)]);
            return ['items' => array_map(fn($a) => [
                'id' => (int)$a['id'], 'title' => $a['title'], 'body' => $a['body'], 'createdAt' => (int)$a['created_at'] * 1000,
            ], $q->fetchAll())];

        // ---------- Administration ----------
        case 'GET admin/stats': return admin_stats();
        case 'GET admin/users': return admin_users();
        case 'POST admin/user': return admin_user_action();
        case 'POST admin/announce':
            $a = require_admin();
            $b = body();
            $title = str_in($b, 'title', 120);
            $text = str_in($b, 'body', 2000);
            if ($title === '') fail(400, msg('Titre requis.', 'Titel erforderlich.'));
            db()->prepare('INSERT INTO announcements (title, body, created_at, created_by) VALUES (?, ?, ?, ?)')
                ->execute([$title, $text, time(), $a['id']]);
            return ['ok' => true];
        case 'POST admin/announce-delete':
            require_admin();
            db()->prepare('DELETE FROM announcements WHERE id = ?')->execute([(int)(body()['id'] ?? 0)]);
            return ['ok' => true];
        case 'POST admin/test-mail': return admin_test_mail();
        case 'POST admin/test-ai': return admin_test_ai();
        case 'GET admin/announcements':
            require_admin();
            $rows = db()->query('SELECT id, title, body, created_at FROM announcements ORDER BY created_at DESC LIMIT 50')->fetchAll();
            return ['items' => array_map(fn($a) => ['id' => (int)$a['id'], 'title' => $a['title'], 'body' => $a['body'], 'createdAt' => (int)$a['created_at'] * 1000], $rows)];
    }
    fail(404, msg('Route inconnue.', 'Unbekannte Route.'));
}

function register(): array {
    $cfg = config();
    $b = body();
    rate_limit('reg:' . client_ip(), 10, 3600);
    $username = strtolower(str_in($b, 'username', 32));
    $display = str_in($b, 'displayName', 60) ?: $username;
    $email = normalize_email(str_in($b, 'email', 190));
    $pass = (string)($b['password'] ?? '');
    $count = (int)db()->query('SELECT COUNT(*) FROM users')->fetchColumn();
    $first = $count === 0;
    if (!$first) {
        if (!$cfg['open_registration']) fail(403, msg('Les inscriptions sont fermées. Demande un compte à l’administrateur.', 'Die Registrierung ist geschlossen. Frag den Administrator nach einem Konto.'));
        if ($cfg['invite_code'] !== '' && !hash_equals($cfg['invite_code'], (string)($b['invite'] ?? ''))) fail(403, msg('Code d’invitation incorrect.', 'Falscher Einladungscode.'));
    }
    if (!preg_match('/^[a-z0-9_.-]{3,24}$/', $username)) fail(400, msg('Nom d’utilisateur : 3 à 24 caractères (lettres, chiffres, . _ -).', 'Benutzername: 3 bis 24 Zeichen (Buchstaben, Ziffern, . _ -).'));
    if (strlen($pass) < 8) fail(400, msg('Le mot de passe doit contenir au moins 8 caractères.', 'Das Passwort muss mindestens 8 Zeichen haben.'));
    $verify = verification_required();
    if ($verify && $email === '') fail(400, msg('Une adresse e-mail est nécessaire pour vérifier ton compte.', 'Zur Bestätigung deines Kontos ist eine E-Mail-Adresse nötig.'));
    if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) fail(400, msg('Adresse e-mail invalide.', 'Ungültige E-Mail-Adresse.'));
    if ($email !== '' && email_taken($email)) fail(409, msg('Cette adresse e-mail est déjà utilisée.', 'Diese E-Mail-Adresse wird bereits verwendet.'));
    $q = db()->prepare('SELECT 1 FROM users WHERE username = ?');
    $q->execute([$username]);
    if ($q->fetch()) fail(409, msg('Ce nom d’utilisateur est déjà pris.', 'Dieser Benutzername ist schon vergeben.'));
    $avatars = ['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7'];
    db()->prepare('INSERT INTO users (username, email, display_name, pass_hash, role, avatar, created_at, last_seen, email_verified) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
        ->execute([$username, $email ?: null, $display, password_hash($pass, PASSWORD_DEFAULT), $first ? 'admin' : 'user', $avatars[random_int(0, count($avatars) - 1)], time(), time(), $verify ? 0 : 1]);
    $id = (int)db()->lastInsertId();
    $u = db()->query("SELECT * FROM users WHERE id = $id")->fetch();
    $mailError = null;
    if ($verify) {
        try {
            send_code($u, 'verify');
        } catch (HttpError $e) {
            $mailError = $e->getMessage(); // le compte existe : l'élève pourra redemander un code
        }
    }
    return ['token' => new_session($id), 'user' => public_user($u), 'firstAdmin' => $first, 'mailError' => $mailError];
}

function login(): array {
    $b = body();
    $login = strtolower(normalize_email(str_in($b, 'username', 190)));
    $pass = (string)($b['password'] ?? '');
    rate_limit('login:' . client_ip() . ':' . $login, 8, 600);
    $q = db()->prepare('SELECT * FROM users WHERE username = ? OR LOWER(email) = ?');
    $q->execute([$login, $login]);
    $u = $q->fetch();
    if (!$u || !password_verify($pass, $u['pass_hash'])) fail(401, msg('Identifiant ou mot de passe incorrect.', 'Benutzername oder Passwort falsch.'));
    if ((int)$u['disabled']) fail(403, msg('Ce compte est désactivé. Contacte l’administrateur.', 'Dieses Konto ist deaktiviert. Wende dich an den Administrator.'));
    if (password_needs_rehash($u['pass_hash'], PASSWORD_DEFAULT))
        db()->prepare('UPDATE users SET pass_hash = ? WHERE id = ?')->execute([password_hash($pass, PASSWORD_DEFAULT), $u['id']]);
    db()->prepare('DELETE FROM sessions WHERE expires_at < ?')->execute([time()]);
    $devices = is_array($b['devices'] ?? null) ? $b['devices'] : [];
    if (two_factor_needed($u, $devices)) {
        // mot de passe correct, mais nouvel appareil : on envoie un code et on attend la 2e étape
        rate_limit('2fa-send:' . $u['id'], 6, 900);
        $ticket = send_code($u, 'login');
        return ['twoFactor' => true, 'ticket' => $ticket, 'email' => mask_email((string)$u['email'])];
    }
    return ['token' => new_session((int)$u['id']), 'user' => public_user($u)];
}

/** Retrouve l'utilisateur d'une connexion en attente (ticket = lien du code de connexion). */
function login_ticket_user(string $ticket): array {
    if (!preg_match('/^[a-f0-9]{48}$/', $ticket)) fail(400, msg('Connexion expirée. Recommence.', 'Anmeldung abgelaufen. Bitte neu anmelden.'));
    $q = db()->prepare("SELECT u.* FROM email_codes c JOIN users u ON u.id = c.user_id WHERE c.purpose = 'login' AND c.link_hash = ?");
    $q->execute([hash('sha256', $ticket)]);
    $u = $q->fetch();
    if (!$u) fail(400, msg('Connexion expirée. Recommence.', 'Anmeldung abgelaufen. Bitte neu anmelden.'));
    if ((int)$u['disabled']) fail(403, msg('Ce compte est désactivé. Contacte l’administrateur.', 'Dieses Konto ist deaktiviert. Wende dich an den Administrator.'));
    return $u;
}

function login_verify(): array {
    $b = body();
    rate_limit('2fa:' . client_ip(), 20, 900);
    $u = login_ticket_user((string)($b['ticket'] ?? ''));
    if (!check_code((int)$u['id'], 'login', (string)($b['code'] ?? ''))) fail(400, msg('Code incorrect.', 'Falscher Code.'));
    $out = ['token' => new_session((int)$u['id']), 'user' => public_user($u)];
    if (!empty($b['remember'])) $out['device'] = trust_device((int)$u['id']);
    return $out;
}

function login_resend(): array {
    $u = login_ticket_user((string)(body()['ticket'] ?? ''));
    rate_limit('2fa-send:' . $u['id'], 6, 900);
    return ['ticket' => send_code($u, 'login'), 'email' => mask_email((string)$u['email'])];
}

function my_devices(): array {
    $u = current_user();
    $q = db()->prepare('SELECT label, created_at, expires_at FROM trusted_devices WHERE user_id = ? AND expires_at > ? ORDER BY created_at DESC');
    $q->execute([$u['id'], time()]);
    return ['items' => array_map(fn($r) => ['label' => $r['label'], 'createdAt' => (int)$r['created_at'] * 1000, 'expiresAt' => (int)$r['expires_at'] * 1000], $q->fetchAll()),
        'available' => mail_enabled() && (bool)config()['two_factor']];
}

function revoke_devices(): array {
    $u = current_user();
    db()->prepare('DELETE FROM trusted_devices WHERE user_id = ?')->execute([$u['id']]);
    return ['ok' => true];
}

function set_two_factor(): array {
    $u = current_user();
    $b = body();
    $on = !empty($b['enabled']);
    // désactiver demande le mot de passe
    if (!$on && !password_verify((string)($b['password'] ?? ''), $u['pass_hash'])) fail(403, msg('Mot de passe incorrect.', 'Falsches Passwort.'));
    db()->prepare('UPDATE users SET two_factor = ? WHERE id = ?')->execute([$on ? 1 : 0, $u['id']]);
    if (!$on) db()->prepare('DELETE FROM trusted_devices WHERE user_id = ?')->execute([$u['id']]);
    $q = db()->prepare('SELECT * FROM users WHERE id = ?');
    $q->execute([$u['id']]);
    return ['user' => public_user($q->fetch())];
}

function update_me(): array {
    $u = current_user();
    $b = body();
    $fields = [];
    $vals = [];
    if (isset($b['displayName'])) {
        $d = str_in($b, 'displayName', 60);
        if ($d === '') fail(400, msg('Nom affiché requis.', 'Angezeigter Name erforderlich.'));
        $fields[] = 'display_name = ?';
        $vals[] = $d;
    }
    if (isset($b['avatar'])) {
        $fields[] = 'avatar = ?';
        $vals[] = mb_substr(str_in($b, 'avatar', 16), 0, 4);
    }
    $emailChanged = false;
    if (isset($b['email'])) {
        $e = normalize_email(str_in($b, 'email', 190));
        if ($e !== '' && !filter_var($e, FILTER_VALIDATE_EMAIL)) fail(400, msg('Adresse e-mail invalide.', 'Ungültige E-Mail-Adresse.'));
        if (strcasecmp($e, (string)$u['email']) !== 0) {
            if ($e === '' && verification_required()) fail(400, msg('Une adresse e-mail est nécessaire.', 'Eine E-Mail-Adresse ist nötig.'));
            if ($e !== '' && email_taken($e, (int)$u['id'])) fail(409, msg('Cette adresse e-mail est déjà utilisée.', 'Diese E-Mail-Adresse wird bereits verwendet.'));
            $fields[] = 'email = ?';
            $vals[] = $e ?: null;
            if (verification_required()) {
                $fields[] = 'email_verified = 0';
                $emailChanged = true;
            }
        }
    }
    if (isset($b['newPassword'])) {
        if (!password_verify((string)($b['oldPassword'] ?? ''), $u['pass_hash'])) fail(403, msg('Ancien mot de passe incorrect.', 'Altes Passwort falsch.'));
        if (strlen((string)$b['newPassword']) < 8) fail(400, msg('Le mot de passe doit contenir au moins 8 caractères.', 'Das Passwort muss mindestens 8 Zeichen haben.'));
        $fields[] = 'pass_hash = ?';
        $vals[] = password_hash((string)$b['newPassword'], PASSWORD_DEFAULT);
    }
    if ($fields) {
        $vals[] = $u['id'];
        db()->prepare('UPDATE users SET ' . implode(', ', $fields) . ' WHERE id = ?')->execute($vals);
    }
    $q = db()->prepare('SELECT * FROM users WHERE id = ?');
    $q->execute([$u['id']]);
    $fresh = $q->fetch();
    if ($emailChanged) {
        rate_limit('resend:' . $u['id'], 5, 3600);
        send_code($fresh, 'verify');
    }
    return ['user' => public_user($fresh)];
}

function forgot(): array {
    if (!mail_enabled()) fail(400, msg('La récupération par e-mail n’est pas activée. Demande un nouveau mot de passe à l’administrateur.', 'Die Wiederherstellung per E-Mail ist nicht aktiviert. Frag den Administrator nach einem neuen Passwort.'));
    $login = strtolower(normalize_email(str_in(body(), 'username', 190)));
    rate_limit('forgot:' . client_ip(), 10, 3600);
    $q = db()->prepare('SELECT * FROM users WHERE username = ? OR LOWER(email) = ?');
    $q->execute([$login, $login]);
    $u = $q->fetch();
    // même réponse que le compte existe ou non (on ne révèle pas qui est inscrit)
    if ($u && $u['email'] && !(int)$u['disabled']) {
        rate_limit('forgot-user:' . $u['id'], 3, 3600);
        send_code($u, 'reset');
    }
    return ['ok' => true];
}

function reset_password(): array {
    $b = body();
    $login = strtolower(normalize_email(str_in($b, 'username', 190)));
    $pass = (string)($b['password'] ?? '');
    rate_limit('reset:' . client_ip(), 15, 3600);
    if (strlen($pass) < 8) fail(400, msg('Le mot de passe doit contenir au moins 8 caractères.', 'Das Passwort muss mindestens 8 Zeichen haben.'));
    $q = db()->prepare('SELECT * FROM users WHERE username = ? OR LOWER(email) = ?');
    $q->execute([$login, $login]);
    $u = $q->fetch();
    if (!$u || (int)$u['disabled']) fail(400, msg('Code incorrect.', 'Falscher Code.'));
    if (!check_code((int)$u['id'], 'reset', (string)($b['code'] ?? ''))) fail(400, msg('Code incorrect.', 'Falscher Code.'));
    // le code reçu par e-mail prouve aussi que l'adresse est valide
    db()->prepare('UPDATE users SET pass_hash = ?, email_verified = 1 WHERE id = ?')->execute([password_hash($pass, PASSWORD_DEFAULT), $u['id']]);
    db()->prepare('DELETE FROM sessions WHERE user_id = ?')->execute([$u['id']]);
    $u['email_verified'] = 1;
    return ['token' => new_session((int)$u['id']), 'user' => public_user($u)];
}

function save_progress(): array {
    $u = verified_user();
    $b = body();
    $data = $b['data'] ?? null;
    if (!is_string($data) || strlen($data) > 7_000_000) fail(400, msg('Progression invalide.', 'Ungültiger Fortschritt.'));
    $d = json_decode($data, true);
    if (!is_array($d) || ($d['app'] ?? '') !== 'kleos') fail(400, msg('Progression invalide.', 'Ungültiger Fortschritt.'));
    $now = (int)round(microtime(true) * 1000);
    $pdo = db();
    $pdo->prepare('DELETE FROM progress WHERE user_id = ?')->execute([$u['id']]);
    $pdo->prepare('INSERT INTO progress (user_id, data, updated_at) VALUES (?, ?, ?)')->execute([$u['id'], $data, $now]);
    if (isset($b['stats'])) save_stats((int)$u['id'], $b['stats']);
    return ['ok' => true, 'updatedAt' => $now];
}

function save_stats(int $uid, $s): void {
    if (!is_array($s)) return;
    $levels = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
    $cefr = in_array($s['cefr'] ?? '', $levels, true) ? $s['cefr'] : 'A1';
    $week = preg_match('/^\d{4}-W\d{2}$/', (string)($s['weekId'] ?? '')) ? $s['weekId'] : week_id();
    $clamp = fn($v, $max) => max(0, min($max, (int)$v));
    $pdo = db();
    $pdo->prepare('DELETE FROM stats WHERE user_id = ?')->execute([$uid]);
    $pdo->prepare('INSERT INTO stats (user_id, xp_total, xp_week, week_id, cefr, cefr_pct, streak, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        ->execute([$uid, $clamp($s['xpTotal'] ?? 0, 100_000_000), $clamp($s['xpWeek'] ?? 0, 10_000_000), $week, $cefr, $clamp($s['cefrPct'] ?? 0, 100), $clamp($s['streak'] ?? 0, 100_000), time()]);
}

function leaderboard(): array {
    $me = verified_user();
    $scope = ($_GET['scope'] ?? 'week') === 'all' ? 'all' : 'week';
    $week = week_id();
    $xp = $scope === 'week' ? "CASE WHEN s.week_id = ? THEN s.xp_week ELSE 0 END" : 's.xp_total';
    $sql = "SELECT u.id, u.display_name, u.username, u.avatar, COALESCE(s.cefr,'A1') AS cefr, COALESCE(s.cefr_pct,0) AS cefr_pct,
                   COALESCE(s.streak,0) AS streak, COALESCE($xp, 0) AS xp
            FROM users u LEFT JOIN stats s ON s.user_id = u.id
            WHERE u.disabled = 0 AND u.role <> 'admin'
            ORDER BY xp DESC, u.display_name ASC";
    $q = db()->prepare($sql);
    $q->execute($scope === 'week' ? [$week] : []);
    $rows = $q->fetchAll();
    $list = [];
    $myRank = null;
    foreach ($rows as $i => $r) {
        $item = [
            'rank' => $i + 1, 'id' => (int)$r['id'], 'name' => $r['display_name'], 'username' => $r['username'],
            'avatar' => $r['avatar'], 'xp' => (int)$r['xp'], 'cefr' => $r['cefr'], 'cefrPct' => (int)$r['cefr_pct'], 'streak' => (int)$r['streak'],
        ];
        if ((int)$r['id'] === (int)$me['id']) $myRank = $item;
        if ($i < 50) $list[] = $item;
    }
    return ['scope' => $scope, 'week' => $week, 'items' => $list, 'me' => $myRank, 'total' => count($rows)];
}

function admin_stats(): array {
    require_admin();
    $pdo = db();
    $now = time();
    $n = fn(string $sql, array $p = []) => (function () use ($pdo, $sql, $p) { $q = $pdo->prepare($sql); $q->execute($p); return (int)$q->fetchColumn(); })();
    $levels = $pdo->query('SELECT cefr, COUNT(*) AS n FROM stats GROUP BY cefr')->fetchAll();
    return [
        'users' => $n('SELECT COUNT(*) FROM users'),
        'active7' => $n('SELECT COUNT(*) FROM users WHERE last_seen > ?', [$now - 7 * 86400]),
        'active1' => $n('SELECT COUNT(*) FROM users WHERE last_seen > ?', [$now - 86400]),
        'xpWeek' => $n('SELECT COALESCE(SUM(xp_week),0) FROM stats WHERE week_id = ?', [week_id()]),
        'xpTotal' => $n('SELECT COALESCE(SUM(xp_total),0) FROM stats'),
        'levels' => array_map(fn($l) => ['cefr' => $l['cefr'], 'n' => (int)$l['n']], $levels),
    ];
}

function admin_users(): array {
    require_admin();
    $search = '%' . strtolower(trim((string)($_GET['q'] ?? ''))) . '%';
    $q = db()->prepare("SELECT u.*, COALESCE(s.xp_total,0) AS xp_total, COALESCE(s.cefr,'A1') AS cefr, COALESCE(s.cefr_pct,0) AS cefr_pct,
                               COALESCE(s.streak,0) AS streak, COALESCE(p.updated_at,0) AS synced_at
                        FROM users u LEFT JOIN stats s ON s.user_id = u.id LEFT JOIN progress p ON p.user_id = u.id
                        WHERE LOWER(u.username) LIKE ? OR LOWER(u.display_name) LIKE ? OR LOWER(COALESCE(u.email,'')) LIKE ?
                        ORDER BY u.created_at DESC LIMIT 500");
    $q->execute([$search, $search, $search]);
    return ['items' => array_map(fn($u) => public_user($u) + [
        'disabled' => (bool)(int)$u['disabled'],
        'lastSeen' => (int)$u['last_seen'] * 1000,
        'xpTotal' => (int)$u['xp_total'],
        'cefr' => $u['cefr'],
        'cefrPct' => (int)$u['cefr_pct'],
        'streak' => (int)$u['streak'],
        'syncedAt' => (int)$u['synced_at'],
    ], $q->fetchAll())];
}

function admin_user_action(): array {
    $admin = require_admin();
    $b = body();
    $id = (int)($b['id'] ?? 0);
    $action = (string)($b['action'] ?? '');
    $q = db()->prepare('SELECT * FROM users WHERE id = ?');
    $q->execute([$id]);
    $u = $q->fetch();
    if (!$u) fail(404, msg('Utilisateur introuvable.', 'Benutzer nicht gefunden.'));
    $self = $id === (int)$admin['id'];
    switch ($action) {
        case 'make_admin':
            db()->prepare("UPDATE users SET role = 'admin' WHERE id = ?")->execute([$id]);
            return ['ok' => true];
        case 'make_user':
            if ($self) fail(400, msg('Tu ne peux pas retirer tes propres droits.', 'Du kannst dir deine eigenen Rechte nicht entziehen.'));
            db()->prepare("UPDATE users SET role = 'user' WHERE id = ?")->execute([$id]);
            return ['ok' => true];
        case 'disable':
            if ($self) fail(400, msg('Tu ne peux pas désactiver ton propre compte.', 'Du kannst dein eigenes Konto nicht deaktivieren.'));
            db()->prepare('UPDATE users SET disabled = 1 WHERE id = ?')->execute([$id]);
            db()->prepare('DELETE FROM sessions WHERE user_id = ?')->execute([$id]);
            return ['ok' => true];
        case 'enable':
            db()->prepare('UPDATE users SET disabled = 0 WHERE id = ?')->execute([$id]);
            return ['ok' => true];
        case 'verify_email':
            db()->prepare('UPDATE users SET email_verified = 1 WHERE id = ?')->execute([$id]);
            db()->prepare('DELETE FROM email_codes WHERE user_id = ?')->execute([$id]);
            return ['ok' => true];
        case 'reset_password':
            $alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
            $pw = '';
            for ($i = 0; $i < 10; $i++) $pw .= $alphabet[random_int(0, strlen($alphabet) - 1)];
            db()->prepare('UPDATE users SET pass_hash = ? WHERE id = ?')->execute([password_hash($pw, PASSWORD_DEFAULT), $id]);
            db()->prepare('DELETE FROM sessions WHERE user_id = ?')->execute([$id]);
            return ['ok' => true, 'password' => $pw];
        case 'reset_progress':
            db()->prepare('DELETE FROM progress WHERE user_id = ?')->execute([$id]);
            db()->prepare('DELETE FROM stats WHERE user_id = ?')->execute([$id]);
            return ['ok' => true];
        case 'delete':
            if ($self) fail(400, msg('Tu ne peux pas supprimer ton propre compte ici.', 'Du kannst dein eigenes Konto hier nicht löschen.'));
            delete_user($id);
            return ['ok' => true];
    }
    fail(400, msg('Action inconnue.', 'Unbekannte Aktion.'));
}

function delete_user(int $id): void {
    $pdo = db();
    foreach (['sessions', 'progress', 'stats', 'email_codes'] as $t) $pdo->prepare("DELETE FROM $t WHERE user_id = ?")->execute([$id]);
    $pdo->prepare('DELETE FROM users WHERE id = ?')->execute([$id]);
}

/** Diagnostic : envoie un e-mail de test et renvoie la conversation SMTP (sans mot de passe). */
function admin_test_mail(): array {
    $a = require_admin();
    $b = body();
    $to = normalize_email(str_in($b, 'to', 190) ?: (string)$a['email']);
    $driver = in_array($b['driver'] ?? '', ['smtp', 'mail'], true) ? $b['driver'] : null;
    $c = mail_config();
    $summary = [
        'driver' => $driver ?? $c['driver'],
        'host' => $c['smtp_host'], 'port' => $c['smtp_port'], 'secure' => $c['smtp_secure'],
        'user' => normalize_email((string)$c['smtp_user']), 'from' => normalize_email((string)$c['from']),
        'passwordSet' => $c['smtp_pass'] !== '',
        'openssl' => extension_loaded('openssl'),
        'php' => PHP_VERSION,
    ];
    if ($to === '' || !filter_var($to, FILTER_VALIDATE_EMAIL)) fail(400, msg('Indique une adresse e-mail de destination.', 'Gib eine Empfängeradresse an.'));
    $GLOBALS['kleos_driver_override'] = $driver;
    try {
        $ok = msg('Si tu lis ce message, l’envoi d’e-mails de Kléos fonctionne.', 'Wenn du diese Nachricht liest, funktioniert der E-Mail-Versand von Kléos.');
        send_mail($to, 'Test Kléos ✔', $ok, mail_html(msg('Test d’envoi', 'Versandtest'), $ok, 'OK', null, '', msg('E-mail envoyé depuis l’espace admin.', 'E-Mail aus dem Admin-Bereich gesendet.')));
        return ['ok' => true, 'to' => $to, 'config' => $summary, 'transcript' => smtp_log()];
    } catch (Throwable $e) {
        return ['ok' => false, 'to' => $to, 'error' => $e->getMessage(), 'config' => $summary, 'transcript' => smtp_log()];
    }
}
