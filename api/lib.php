<?php
declare(strict_types=1);

function config(): array {
    static $cfg = null;
    if ($cfg !== null) return $cfg;
    $file = getenv('KLEOS_CONFIG') ?: __DIR__ . '/config.php';
    $cfg = is_file($file) ? require $file : [];
    $cfg += [
        'db' => ['driver' => 'sqlite', 'path' => __DIR__ . '/data/kleos.sqlite'],
        'open_registration' => true,
        'invite_code' => '',
        'dev_origin' => '',
        'timezone' => 'Europe/Zurich',
        'mail' => ['driver' => 'none'],
        'require_email_verification' => true,
        'two_factor' => true,
        'site_url' => '',
    ];
    date_default_timezone_set($cfg['timezone']);
    return $cfg;
}

function db(): PDO {
    static $pdo = null;
    if ($pdo) return $pdo;
    $c = config()['db'];
    if (($c['driver'] ?? 'sqlite') === 'mysql') {
        $dsn = sprintf('mysql:host=%s;dbname=%s;charset=utf8mb4', $c['host'], $c['name']);
        $pdo = new PDO($dsn, $c['user'], $c['pass'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    } else {
        $path = $c['path'] ?? __DIR__ . '/data/kleos.sqlite';
        if (!is_dir(dirname($path))) mkdir(dirname($path), 0750, true);
        $pdo = new PDO('sqlite:' . $path, null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
        $pdo->exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
    }
    $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    migrate($pdo);
    return $pdo;
}

/** Crée les tables si besoin (aucune installation manuelle). */
function migrate(PDO $pdo): void {
    $mysql = $pdo->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql';
    $id = $mysql ? 'INT AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
    $text = $mysql ? 'MEDIUMTEXT' : 'TEXT';
    $eng = $mysql ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4' : '';
    $big = $mysql ? 'BIGINT' : 'INTEGER';
    $stmts = [
        "CREATE TABLE IF NOT EXISTS users (
            id $id,
            username VARCHAR(32) NOT NULL UNIQUE,
            email VARCHAR(190) NULL,
            display_name VARCHAR(60) NOT NULL,
            pass_hash VARCHAR(255) NOT NULL,
            role VARCHAR(10) NOT NULL DEFAULT 'user',
            disabled INT NOT NULL DEFAULT 0,
            avatar VARCHAR(16) NOT NULL DEFAULT '',
            created_at $big NOT NULL,
            last_seen $big NOT NULL DEFAULT 0
        )$eng",
        "CREATE TABLE IF NOT EXISTS sessions (
            token_hash CHAR(64) PRIMARY KEY,
            user_id INT NOT NULL,
            created_at $big NOT NULL,
            expires_at $big NOT NULL
        )$eng",
        "CREATE TABLE IF NOT EXISTS progress (
            user_id INT PRIMARY KEY,
            data $text NOT NULL,
            updated_at $big NOT NULL
        )$eng",
        "CREATE TABLE IF NOT EXISTS stats (
            user_id INT PRIMARY KEY,
            xp_total INT NOT NULL DEFAULT 0,
            xp_week INT NOT NULL DEFAULT 0,
            week_id VARCHAR(10) NOT NULL DEFAULT '',
            cefr VARCHAR(4) NOT NULL DEFAULT 'A1',
            cefr_pct INT NOT NULL DEFAULT 0,
            streak INT NOT NULL DEFAULT 0,
            updated_at $big NOT NULL DEFAULT 0
        )$eng",
        "CREATE TABLE IF NOT EXISTS ai_usage (
            user_id INT NOT NULL,
            day VARCHAR(10) NOT NULL,
            n INT NOT NULL DEFAULT 0,
            PRIMARY KEY (user_id, day)
        )$eng",
        "CREATE TABLE IF NOT EXISTS ai_chat_usage (
            user_id INT NOT NULL,
            day VARCHAR(10) NOT NULL,
            n INT NOT NULL DEFAULT 0,
            PRIMARY KEY (user_id, day)
        )$eng",
        "CREATE TABLE IF NOT EXISTS announcements (
            id $id,
            title VARCHAR(120) NOT NULL,
            body TEXT NOT NULL,
            created_at $big NOT NULL,
            created_by INT NOT NULL
        )$eng",
        "CREATE TABLE IF NOT EXISTS email_codes (
            user_id INT NOT NULL,
            purpose VARCHAR(10) NOT NULL,
            code_hash CHAR(64) NOT NULL,
            link_hash CHAR(64) NOT NULL,
            expires_at $big NOT NULL,
            tries INT NOT NULL DEFAULT 0,
            PRIMARY KEY (user_id, purpose)
        )$eng",
        "CREATE TABLE IF NOT EXISTS trusted_devices (
            token_hash CHAR(64) PRIMARY KEY,
            user_id INT NOT NULL,
            label VARCHAR(120) NOT NULL DEFAULT '',
            created_at $big NOT NULL,
            expires_at $big NOT NULL
        )$eng",
        "CREATE TABLE IF NOT EXISTS attempts (
            k VARCHAR(190) PRIMARY KEY,
            n INT NOT NULL,
            since $big NOT NULL
        )$eng",
    ];
    foreach ($stmts as $s) $pdo->exec($s);
    // Colonnes ajoutées après la première version : les comptes existants sont considérés comme vérifiés.
    ensure_column($pdo, 'users', 'email_verified', 'INT NOT NULL DEFAULT 1');
    // double authentification par e-mail (activée par défaut pour les comptes avec e-mail confirmé)
    ensure_column($pdo, 'users', 'two_factor', 'INT NOT NULL DEFAULT 1');
}

function ensure_column(PDO $pdo, string $table, string $col, string $def): void {
    $mysql = $pdo->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql';
    $cols = $mysql
        ? array_column($pdo->query("SHOW COLUMNS FROM $table")->fetchAll(PDO::FETCH_ASSOC), 'Field')
        : array_column($pdo->query("PRAGMA table_info($table)")->fetchAll(PDO::FETCH_ASSOC), 'name');
    if (!in_array($col, $cols, true)) $pdo->exec("ALTER TABLE $table ADD COLUMN $col $def");
}

// ---------- HTTP ----------
class HttpError extends Exception {
    public int $status;
    public function __construct(int $status, string $msg) { parent::__construct($msg); $this->status = $status; }
}

function fail(int $status, string $msg): never { throw new HttpError($status, $msg); }

/** Langue de la requête : en-tête X-Kleos-Lang (app), sinon Accept-Language ; allemand par défaut. */
function lang(): string {
    static $l = null;
    if ($l === null) {
        $h = strtolower((string)($_SERVER['HTTP_X_KLEOS_LANG'] ?? ''));
        if ($h === 'fr' || $h === 'de') $l = $h;
        elseif ($h === 'en') $l = 'fr'; // interface anglaise : messages du serveur en français
        else $l = str_starts_with(strtolower((string)($_SERVER['HTTP_ACCEPT_LANGUAGE'] ?? '')), 'fr') ? 'fr' : 'de';
    }
    return $l;
}
/** Texte selon la langue : msg('Erreur', 'Fehler'). */
function msg(string $fr, string $de): string { return lang() === 'fr' ? $fr : $de; }

function send(int $status, $data): void {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
}

function body(): array {
    static $b = null;
    if ($b !== null) return $b;
    $raw = file_get_contents('php://input') ?: '';
    if (strlen($raw) > 8_000_000) fail(413, msg('Requête trop volumineuse.', 'Anfrage zu gross.'));
    $b = $raw === '' ? [] : json_decode($raw, true);
    if (!is_array($b)) fail(400, msg('JSON invalide.', 'Ungültiges JSON.'));
    return $b;
}

function str_in(array $b, string $k, int $max = 200): string {
    $v = $b[$k] ?? '';
    if (!is_string($v)) fail(400, msg("Champ « $k » invalide.", "Feld „$k“ ungültig."));
    $v = trim($v);
    if (mb_strlen($v) > $max) fail(400, msg("Champ « $k » trop long.", "Feld „$k“ zu lang."));
    return $v;
}

function client_ip(): string { return $_SERVER['REMOTE_ADDR'] ?? '0'; }

/** Limite simple : $max essais par fenêtre de $window secondes. */
function rate_limit(string $key, int $max, int $window): void {
    $pdo = db();
    $now = time();
    $row = $pdo->prepare('SELECT n, since FROM attempts WHERE k = ?');
    $row->execute([$key]);
    $r = $row->fetch();
    if (!$r || $now - (int)$r['since'] > $window) {
        $pdo->prepare('DELETE FROM attempts WHERE k = ?')->execute([$key]);
        $pdo->prepare('INSERT INTO attempts (k, n, since) VALUES (?, 1, ?)')->execute([$key, $now]);
        return;
    }
    if ((int)$r['n'] >= $max) fail(429, msg('Trop de tentatives. Réessaie dans quelques minutes.', 'Zu viele Versuche. Versuch es in ein paar Minuten nochmal.'));
    $pdo->prepare('UPDATE attempts SET n = n + 1 WHERE k = ?')->execute([$key]);
}

// ---------- Auth ----------
function bearer(): ?string {
    $h = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if (!$h && function_exists('getallheaders')) {
        foreach (getallheaders() as $k => $v) if (strcasecmp($k, 'Authorization') === 0) $h = $v;
    }
    if (preg_match('/^Bearer\s+([a-f0-9]{64})$/i', $h, $m)) return strtolower($m[1]);
    // Certains hébergements suppriment l'en-tête Authorization : en-tête de secours.
    $x = $_SERVER['HTTP_X_KLEOS_TOKEN'] ?? '';
    return preg_match('/^[a-f0-9]{64}$/i', $x) ? strtolower($x) : null;
}

function new_session(int $userId): string {
    $token = bin2hex(random_bytes(32));
    $now = time();
    db()->prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
        ->execute([hash('sha256', $token), $userId, $now, $now + 60 * 86400]);
    return $token;
}

function current_user(bool $required = true): ?array {
    static $u = false;
    if ($u === false) {
        $u = null;
        $t = bearer();
        if ($t) {
            $q = db()->prepare('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?');
            $q->execute([hash('sha256', $t), time()]);
            $row = $q->fetch();
            if ($row && !(int)$row['disabled']) {
                $u = $row;
                if (time() - (int)$row['last_seen'] > 300)
                    db()->prepare('UPDATE users SET last_seen = ? WHERE id = ?')->execute([time(), $row['id']]);
            }
        }
    }
    if ($required && !$u) fail(401, msg('Connecte-toi pour continuer.', 'Melde dich an, um weiterzumachen.'));
    return $u;
}

function require_admin(): array {
    $u = current_user();
    if ($u['role'] !== 'admin') fail(403, msg('Réservé aux administrateurs.', 'Nur für Administratoren.'));
    return $u;
}

function public_user(array $u): array {
    return [
        'id' => (int)$u['id'],
        'username' => $u['username'],
        'displayName' => $u['display_name'],
        'email' => $u['email'],
        'role' => $u['role'],
        'avatar' => $u['avatar'],
        'emailVerified' => (bool)(int)($u['email_verified'] ?? 1),
        'twoFactor' => (bool)(int)($u['two_factor'] ?? 1),
        'createdAt' => (int)$u['created_at'] * 1000,
    ];
}

/** Semaine ISO, ex. « 2026-W49 » (même calcul que l'app). */
function week_id(?int $ts = null): string { return date('o-\WW', $ts ?? time()); }


// ---------- Vérification de l'e-mail et récupération du mot de passe ----------
require_once __DIR__ . '/mail.php';

/** La vérification est active seulement si l'envoi d'e-mails est configuré. */
function verification_required(): bool {
    return mail_enabled() && (bool)config()['require_email_verification'];
}

/** Utilisateur connecté ET avec une adresse vérifiée (si la vérification est active). */
function verified_user(): array {
    $u = current_user();
    // les administrateurs ne sont jamais bloqués (sinon impossible de réparer l'envoi d'e-mails)
    if (verification_required() && !(int)$u['email_verified'] && $u['role'] !== 'admin') fail(403, msg('Vérifie d’abord ton adresse e-mail.', 'Bestätige zuerst deine E-Mail-Adresse.'));
    return $u;
}

/** Adresse publique du site (pour les liens dans les e-mails). */
function site_url(): string {
    $cfg = trim((string)config()['site_url']);
    if ($cfg !== '') {
        // https://kléos.org → https://xn--klos-cpa.org (les liens dans les e-mails restent cliquables partout)
        if (preg_match('#^(https?://)([^/]+)(.*)$#', $cfg, $m) && preg_match('/[^\x20-\x7e]/', $m[2]) && function_exists('idn_to_ascii'))
            $cfg = $m[1] . (idn_to_ascii(mb_strtolower($m[2]), IDNA_DEFAULT, INTL_IDNA_VARIANT_UTS46) ?: $m[2]) . $m[3];
        return rtrim($cfg, '/') . '/';
    }
    $https = ($_SERVER['HTTPS'] ?? '') === 'on' || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
    $dir = rtrim(str_replace('\\', '/', dirname(dirname($_SERVER['SCRIPT_NAME'] ?? '/api/index.php'))), '/');
    return ($https ? 'https' : 'http') . '://' . ($_SERVER['HTTP_HOST'] ?? 'localhost') . $dir . '/';
}

/** Crée un code à 6 chiffres (30 min) + un jeton de lien, et les envoie par e-mail. */
function send_code(array $u, string $purpose): string {
    if (!$u['email']) fail(400, msg('Aucune adresse e-mail sur ce compte.', 'Für dieses Konto ist keine E-Mail-Adresse hinterlegt.'));
    $code = (string)random_int(100000, 999999);
    $link = bin2hex(random_bytes(24));
    $pdo = db();
    $pdo->prepare('DELETE FROM email_codes WHERE user_id = ? AND purpose = ?')->execute([$u['id'], $purpose]);
    $pdo->prepare('INSERT INTO email_codes (user_id, purpose, code_hash, link_hash, expires_at, tries) VALUES (?, ?, ?, ?, ?, 0)')
        ->execute([$u['id'], $purpose, hash('sha256', $u['id'] . ':' . $code), hash('sha256', $link), time() + 1800]);
    $name = $u['display_name'];
    if ($purpose === 'login') {
        $device = device_label();
        $when = date('d.m.Y H:i');
        if (lang() === 'fr') {
            $subject = "Ton code de connexion Kléos : $code";
            $text = "Bonjour $name,\n\nQuelqu'un (toi, normalement) se connecte à Kléos sur un nouvel appareil.\nAppareil : $device\nDate : $when\n\nTon code de connexion : $code\n\nLe code est valable 10 minutes. Si ce n'est pas toi, ne donne ce code à personne et change ton mot de passe.";
            $html = mail_html('Connexion sur un nouvel appareil', "Bonjour $name, entre ce code dans Kléos pour terminer la connexion ($device, $when) :", $code, null, '', 'Le code est valable 10 minutes. Si ce n’est pas toi, ne donne ce code à personne et change ton mot de passe.');
        } else {
            $subject = "Dein Kléos-Anmeldecode: $code";
            $text = "Hallo $name,\n\njemand (normalerweise du) meldet sich auf einem neuen Gerät bei Kléos an.\nGerät: $device\nZeit: $when\n\nDein Anmeldecode: $code\n\nDer Code ist 10 Minuten gültig. Wenn du das nicht warst, gib den Code niemandem weiter und ändere dein Passwort.";
            $html = mail_html('Anmeldung auf einem neuen Gerät', "Hallo $name, gib diesen Code in Kléos ein, um die Anmeldung abzuschliessen ($device, $when):", $code, null, '', 'Der Code ist 10 Minuten gültig. Wenn du das nicht warst, gib den Code niemandem weiter und ändere dein Passwort.');
        }
    } elseif ($purpose === 'verify') {
        $url = site_url() . 'api/index.php?r=auth/verify-link&u=' . $u['id'] . '&t=' . $link;
        if (lang() === 'fr') {
            $subject = "Ton code Kléos : $code";
            $text = "Bonjour $name,\n\nVoici ton code pour vérifier ton adresse e-mail sur Kléos : $code\n\nOu ouvre ce lien : $url\n\nLe code est valable 30 minutes. Si tu n'as pas créé de compte, ignore ce message.";
            $html = mail_html("Vérifie ton adresse e-mail", "Bonjour $name, entre ce code dans Kléos pour activer ton compte :", $code, $url, 'Vérifier mon adresse', 'Le code est valable 30 minutes. Si tu n’as pas créé de compte sur Kléos, ignore ce message.');
        } else {
            $subject = "Dein Kléos-Code: $code";
            $text = "Hallo $name,\n\nhier ist dein Code, um deine E-Mail-Adresse bei Kléos zu bestätigen: $code\n\nOder öffne diesen Link: $url\n\nDer Code ist 30 Minuten gültig. Wenn du kein Konto erstellt hast, ignoriere diese Nachricht.";
            $html = mail_html('Bestätige deine E-Mail-Adresse', "Hallo $name, gib diesen Code in Kléos ein, um dein Konto zu aktivieren:", $code, $url, 'Adresse bestätigen', 'Der Code ist 30 Minuten gültig. Wenn du kein Konto bei Kléos erstellt hast, ignoriere diese Nachricht.');
        }
    } else {
        if (lang() === 'fr') {
            $subject = "Kléos : code pour changer ton mot de passe";
            $text = "Bonjour $name,\n\nVoici ton code pour choisir un nouveau mot de passe sur Kléos : $code\n\nLe code est valable 30 minutes. Si tu n'as rien demandé, ignore ce message : ton mot de passe ne change pas.";
            $html = mail_html('Nouveau mot de passe', "Bonjour $name, entre ce code dans Kléos pour choisir un nouveau mot de passe :", $code, null, '', 'Le code est valable 30 minutes. Si tu n’as rien demandé, ignore ce message : ton mot de passe ne change pas.');
        } else {
            $subject = "Kléos: Code zum Ändern deines Passworts";
            $text = "Hallo $name,\n\nhier ist dein Code, um bei Kléos ein neues Passwort zu wählen: $code\n\nDer Code ist 30 Minuten gültig. Wenn du nichts angefordert hast, ignoriere diese Nachricht: Dein Passwort bleibt unverändert.";
            $html = mail_html('Neues Passwort', "Hallo $name, gib diesen Code in Kléos ein, um ein neues Passwort zu wählen:", $code, null, '', 'Der Code ist 30 Minuten gültig. Wenn du nichts angefordert hast, ignoriere diese Nachricht: Dein Passwort bleibt unverändert.');
        }
    }
    try {
        send_mail((string)$u['email'], $subject, $text, $html);
    } catch (Throwable $e) {
        error_log('[kleos] e-mail : ' . $e->getMessage());
        fail(502, msg('L’e-mail n’a pas pu être envoyé. Réessaie plus tard ou contacte l’administrateur.', 'Die E-Mail konnte nicht gesendet werden. Versuch es später nochmal oder wende dich an den Administrator.'));
    }
    if ($purpose === 'login') $pdo->prepare('UPDATE email_codes SET expires_at = ? WHERE user_id = ? AND purpose = ?')->execute([time() + 600, $u['id'], $purpose]);
    return $link;
}

/** Navigateur et système, pour l'e-mail de connexion et la liste des appareils. */
function device_label(): string {
    $ua = (string)($_SERVER['HTTP_USER_AGENT'] ?? '');
    $b = 'Browser';
    foreach (['Edg/' => 'Edge', 'OPR/' => 'Opera', 'Firefox/' => 'Firefox', 'Chrome/' => 'Chrome', 'Safari/' => 'Safari'] as $k => $v) if (str_contains($ua, $k)) { $b = $v; break; }
    $os = '';
    foreach (['iPhone' => 'iPhone', 'iPad' => 'iPad', 'Android' => 'Android', 'Mac OS X' => 'Mac', 'Windows' => 'Windows', 'Linux' => 'Linux'] as $k => $v) if (str_contains($ua, $k)) { $os = $v; break; }
    return $os ? "$b, $os" : $b;
}

/** Double authentification nécessaire pour ce compte et cet appareil ? */
function two_factor_needed(array $u, array $deviceTokens): bool {
    if (!mail_enabled() || !config()['two_factor']) return false;
    if (!(int)($u['two_factor'] ?? 1) || !$u['email'] || !(int)($u['email_verified'] ?? 1)) return false;
    $pdo = db();
    $pdo->prepare('DELETE FROM trusted_devices WHERE expires_at < ?')->execute([time()]);
    foreach (array_slice($deviceTokens, 0, 10) as $t) {
        if (!is_string($t) || !preg_match('/^[a-f0-9]{64}$/', $t)) continue;
        $q = $pdo->prepare('SELECT user_id FROM trusted_devices WHERE token_hash = ?');
        $q->execute([hash('sha256', $t)]);
        if ((int)($q->fetchColumn() ?: 0) === (int)$u['id']) return false;
    }
    return true;
}

/** Mémorise cet appareil 90 jours ; renvoie le jeton à garder côté client. */
function trust_device(int $uid): string {
    $t = bin2hex(random_bytes(32));
    db()->prepare('INSERT INTO trusted_devices (token_hash, user_id, label, created_at, expires_at) VALUES (?, ?, ?, ?, ?)')
        ->execute([hash('sha256', $t), $uid, device_label(), time(), time() + 90 * 86400]);
    return $t;
}

/** Adresse masquée pour l'écran du code : l•••@gmail.com */
function mask_email(string $e): string {
    [$a, $d] = array_pad(explode('@', $e, 2), 2, '');
    return mb_substr($a, 0, 1) . '•••@' . $d;
}

/** Vérifie un code (5 essais max). */
function check_code(int $uid, string $purpose, string $code): bool {
    $pdo = db();
    $q = $pdo->prepare('SELECT * FROM email_codes WHERE user_id = ? AND purpose = ?');
    $q->execute([$uid, $purpose]);
    $r = $q->fetch();
    if (!$r || (int)$r['expires_at'] < time()) fail(400, msg('Code expiré. Demande un nouveau code.', 'Code abgelaufen. Fordere einen neuen Code an.'));
    if ((int)$r['tries'] >= 5) fail(429, msg('Trop d’essais. Demande un nouveau code.', 'Zu viele Versuche. Fordere einen neuen Code an.'));
    if (!hash_equals($r['code_hash'], hash('sha256', $uid . ':' . preg_replace('/\D/', '', $code)))) {
        $pdo->prepare('UPDATE email_codes SET tries = tries + 1 WHERE user_id = ? AND purpose = ?')->execute([$uid, $purpose]);
        return false;
    }
    $pdo->prepare('DELETE FROM email_codes WHERE user_id = ? AND purpose = ?')->execute([$uid, $purpose]);
    return true;
}

function email_taken(string $email, int $exceptId = 0): bool {
    $q = db()->prepare('SELECT 1 FROM users WHERE LOWER(email) = ? AND id <> ?');
    $q->execute([strtolower($email), $exceptId]);
    return (bool)$q->fetch();
}

/** Adresse e-mail avec domaine accentué (ex. kléos.org) → forme ASCII (xn--klos-cpa.org) utilisable partout. */
function normalize_email(string $email): string {
    $email = trim($email);
    $at = strrpos($email, '@');
    if ($at === false) return $email;
    $domain = substr($email, $at + 1);
    if (preg_match('/[^\x20-\x7e]/', $domain) && function_exists('idn_to_ascii')) {
        $ascii = idn_to_ascii(mb_strtolower($domain), IDNA_DEFAULT, INTL_IDNA_VARIANT_UTS46);
        if ($ascii) $domain = $ascii;
    }
    return substr($email, 0, $at + 1) . $domain;
}
