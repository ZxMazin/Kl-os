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
        "CREATE TABLE IF NOT EXISTS announcements (
            id $id,
            title VARCHAR(120) NOT NULL,
            body TEXT NOT NULL,
            created_at $big NOT NULL,
            created_by INT NOT NULL
        )$eng",
        "CREATE TABLE IF NOT EXISTS attempts (
            k VARCHAR(190) PRIMARY KEY,
            n INT NOT NULL,
            since $big NOT NULL
        )$eng",
    ];
    foreach ($stmts as $s) $pdo->exec($s);
}

// ---------- HTTP ----------
class HttpError extends Exception {
    public int $status;
    public function __construct(int $status, string $msg) { parent::__construct($msg); $this->status = $status; }
}

function fail(int $status, string $msg): never { throw new HttpError($status, $msg); }

function send(int $status, $data): void {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
}

function body(): array {
    static $b = null;
    if ($b !== null) return $b;
    $raw = file_get_contents('php://input') ?: '';
    if (strlen($raw) > 8_000_000) fail(413, 'Requête trop volumineuse.');
    $b = $raw === '' ? [] : json_decode($raw, true);
    if (!is_array($b)) fail(400, 'JSON invalide.');
    return $b;
}

function str_in(array $b, string $k, int $max = 200): string {
    $v = $b[$k] ?? '';
    if (!is_string($v)) fail(400, "Champ « $k » invalide.");
    $v = trim($v);
    if (mb_strlen($v) > $max) fail(400, "Champ « $k » trop long.");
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
    if ((int)$r['n'] >= $max) fail(429, 'Trop de tentatives. Réessaie dans quelques minutes.');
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
    if ($required && !$u) fail(401, 'Connecte-toi pour continuer.');
    return $u;
}

function require_admin(): array {
    $u = current_user();
    if ($u['role'] !== 'admin') fail(403, 'Réservé aux administrateurs.');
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
        'createdAt' => (int)$u['created_at'] * 1000,
    ];
}

/** Semaine ISO, ex. « 2026-W49 » (même calcul que l'app). */
function week_id(?int $ts = null): string { return date('o-\WW', $ts ?? time()); }
