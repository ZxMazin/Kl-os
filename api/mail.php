<?php
declare(strict_types=1);

// Envoi d'e-mails sans bibliothèque externe.
// Pilotes : 'smtp' (recommandé, ex. boîte mail Hostinger), 'mail' (fonction mail() de PHP),
// 'log' (écrit les e-mails dans api/data/mail.log — tests), 'none' (désactivé).

function mail_config(): array {
    return (config()['mail'] ?? []) + [
        'driver' => 'none',
        'from' => '',
        'from_name' => 'Kléos',
        'smtp_host' => 'smtp.hostinger.com',
        'smtp_port' => 465,
        'smtp_secure' => 'ssl', // 'ssl' (465), 'tls' (587, STARTTLS) ou 'none'
        'smtp_user' => '',
        'smtp_pass' => '',
        'log_file' => __DIR__ . '/data/mail.log',
    ];
}

function mail_enabled(): bool {
    return mail_config()['driver'] !== 'none';
}

function encode_header(string $s): string {
    return preg_match('/[^\x20-\x7e]/', $s) ? '=?UTF-8?B?' . base64_encode($s) . '?=' : $s;
}

function build_message(string $to, string $subject, string $text, string $html, array $c): string {
    $boundary = 'kleos_' . bin2hex(random_bytes(8));
    $domain = substr(strrchr($c['from'], '@') ?: '@kleos.local', 1);
    $headers = [
        'Date: ' . date(DATE_RFC2822),
        'From: ' . encode_header($c['from_name']) . ' <' . $c['from'] . '>',
        'To: <' . $to . '>',
        'Subject: ' . encode_header($subject),
        'Message-ID: <' . bin2hex(random_bytes(12)) . '@' . $domain . '>',
        'MIME-Version: 1.0',
        'Content-Type: multipart/alternative; boundary="' . $boundary . '"',
    ];
    $body = "--$boundary\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n"
        . chunk_split(base64_encode($text))
        . "--$boundary\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n"
        . chunk_split(base64_encode($html))
        . "--$boundary--\r\n";
    return implode("\r\n", $headers) . "\r\n\r\n" . $body;
}

/** Envoie un e-mail ; lève une exception en cas d'échec. */
function send_mail(string $to, string $subject, string $text, string $html): void {
    $c = mail_config();
    $to = normalize_email($to);
    $c['from'] = normalize_email((string)$c['from']);
    $c['smtp_user_raw'] = (string)$c['smtp_user'];
    $c['smtp_user'] = normalize_email((string)$c['smtp_user']);
    if (!filter_var($to, FILTER_VALIDATE_EMAIL)) throw new RuntimeException('Adresse invalide');
    if ($c['from'] === '') $c['from'] = $c['smtp_user'] ?: 'noreply@' . ($_SERVER['HTTP_HOST'] ?? 'localhost');
    if (!empty($GLOBALS['kleos_driver_override'])) $c['driver'] = $GLOBALS['kleos_driver_override'];
    switch ($c['driver']) {
        case 'log':
            file_put_contents($c['log_file'], "=== " . date('c') . " TO: $to SUBJECT: $subject\n$text\n\n", FILE_APPEND | LOCK_EX);
            return;
        case 'mail':
            $msg = build_message($to, $subject, $text, $html, $c);
            [$head, $body] = explode("\r\n\r\n", $msg, 2);
            // mail() ajoute lui-même To et Subject
            $head = implode("\r\n", array_filter(explode("\r\n", $head), fn($h) => !preg_match('/^(To|Subject):/i', $h)));
            if (!mail($to, encode_header($subject), $body, $head, '-f' . $c['from'])) throw new RuntimeException('mail() a échoué');
            return;
        case 'smtp':
            smtp_send($to, build_message($to, $subject, $text, $html, $c), $c);
            return;
    }
    throw new RuntimeException('Envoi d’e-mails désactivé');
}

/** Journal de la dernière conversation SMTP (mots de passe masqués), pour le diagnostic admin. */
function smtp_log(?string $line = null): array {
    static $log = [];
    if ($line === '__reset__') $log = [];
    elseif ($line !== null) $log[] = $line;
    return $log;
}

/**
 * Envoi SMTP. Essaie plusieurs réglages si le premier échoue :
 * le port configuré puis l'autre (465 SSL ↔ 587 STARTTLS), et l'identifiant sous forme
 * ASCII (xn--…) puis accentuée (kléos.org), avec AUTH LOGIN puis AUTH PLAIN.
 */
function smtp_send(string $to, string $message, array $c): void {
    smtp_log('__reset__');
    $attempts = [[(int)$c['smtp_port'], $c['smtp_secure']]];
    if ($c['smtp_secure'] === 'ssl') $attempts[] = [587, 'tls'];
    elseif ($c['smtp_secure'] === 'tls') $attempts[] = [465, 'ssl'];
    $users = array_values(array_unique(array_filter([$c['smtp_user'], $c['smtp_user_raw'] ?? ''])));
    $last = null;
    foreach ($attempts as [$port, $secure]) {
        try {
            smtp_session($to, $message, $c, $port, $secure, $users);
            return;
        } catch (SmtpConnectError $e) {
            $last = $e; // problème de connexion : on essaie l'autre port
            smtp_log('!! ' . $e->getMessage());
        }
    }
    throw $last ?? new RuntimeException('SMTP : échec');
}

class SmtpConnectError extends RuntimeException {}

function smtp_session(string $to, string $message, array $c, int $port, string $secure, array $users): void {
    $host = ($secure === 'ssl' ? 'ssl://' : '') . $c['smtp_host'];
    smtp_log("-- connexion $host:$port ($secure)");
    $ctx = stream_context_create(['ssl' => ['verify_peer' => true, 'verify_peer_name' => true, 'peer_name' => $c['smtp_host']]]);
    $fp = @stream_socket_client("$host:$port", $errno, $errstr, 12, STREAM_CLIENT_CONNECT, $ctx);
    if (!$fp) throw new SmtpConnectError("Connexion impossible à {$c['smtp_host']}:$port : $errstr ($errno)");
    stream_set_timeout($fp, 15);
    $read = function () use ($fp): array {
        $lines = '';
        while (($line = fgets($fp, 515)) !== false) {
            $lines .= $line;
            if (strlen($line) < 4 || $line[3] === ' ') break;
        }
        foreach (explode("\n", trim($lines)) as $l) smtp_log('S: ' . trim($l));
        return [(int)substr($lines, 0, 3), $lines];
    };
    $send = function (string $line, string $shown = '') use ($fp) {
        smtp_log('C: ' . ($shown ?: $line));
        fwrite($fp, $line . "\r\n");
    };
    $cmd = function (string $line, array $expect, string $shown = '') use ($send, $read): array {
        $send($line, $shown);
        [$code, $resp] = $read();
        if (!in_array($code, $expect, true)) throw new RuntimeException('Le serveur SMTP a répondu : ' . trim($resp));
        return [$code, $resp];
    };
    try {
        [$code, $resp] = $read();
        if ($code !== 220) throw new SmtpConnectError('Accueil SMTP inattendu : ' . trim($resp));
        $ehlo = 'EHLO ' . preg_replace('/[^a-z0-9.-]/i', '', $_SERVER['SERVER_NAME'] ?? 'localhost');
        [, $caps] = $cmd($ehlo, [250]);
        if ($secure === 'tls') {
            $cmd('STARTTLS', [220]);
            if (!stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) throw new SmtpConnectError('STARTTLS a échoué');
            [, $caps] = $cmd($ehlo, [250]);
        }
        if ($users && $c['smtp_pass'] !== '') {
            $ok = false;
            $methods = stripos($caps, 'PLAIN') !== false && stripos($caps, 'LOGIN') === false ? ['PLAIN'] : ['LOGIN', 'PLAIN'];
            foreach ($users as $user) {
                foreach ($methods as $m) {
                    try {
                        if ($m === 'LOGIN') {
                            $cmd('AUTH LOGIN', [334]);
                            $cmd(base64_encode($user), [334], "(identifiant $user)");
                            $cmd(base64_encode($c['smtp_pass']), [235], '(mot de passe masqué)');
                        } else {
                            $cmd('AUTH PLAIN ' . base64_encode("\0$user\0" . $c['smtp_pass']), [235], "AUTH PLAIN (identifiant $user, mot de passe masqué)");
                        }
                        $ok = true;
                        break 2;
                    } catch (RuntimeException $e) {
                        smtp_log('!! authentification refusée');
                        // on remet la session dans un état propre avant l'essai suivant
                        try { $cmd('RSET', [250]); } catch (RuntimeException $e2) { /* ignore */ }
                    }
                }
            }
            if (!$ok) throw new RuntimeException('Authentification SMTP refusée : vérifie smtp_user (adresse complète de la boîte) et smtp_pass (mot de passe de la boîte mail).');
        }
        $cmd('MAIL FROM:<' . $c['from'] . '>', [250]);
        $cmd('RCPT TO:<' . $to . '>', [250, 251]);
        $cmd('DATA', [354]);
        $data = preg_replace('/^\./m', '..', $message);
        $cmd($data . "\r\n.", [250], '(contenu du message)');
        $cmd('QUIT', [221]);
    } finally {
        fclose($fp);
    }
}

/** Gabarit HTML sobre pour les e-mails de Kléos. */
function mail_html(string $title, string $intro, string $code, ?string $link, string $linkLabel, string $footer): string {
    $e = fn($s) => htmlspecialchars($s, ENT_QUOTES, 'UTF-8');
    $btn = $link ? '<p style="margin:24px 0"><a href="' . $e($link) . '" style="background:#58cc6a;color:#0c2410;text-decoration:none;font-weight:800;padding:12px 22px;border-radius:12px;display:inline-block">' . $e($linkLabel) . '</a></p>' : '';
    return '<!doctype html><html><body style="margin:0;background:#0e1621;font-family:Arial,Helvetica,sans-serif;color:#eef3f8">'
        . '<div style="max-width:520px;margin:0 auto;padding:32px 20px">'
        . '<div style="font-size:26px;font-weight:900;color:#58cc6a">kléos</div>'
        . '<h1 style="font-size:20px;margin:22px 0 10px">' . $e($title) . '</h1>'
        . '<p style="color:#c9d4de;line-height:1.5">' . $e($intro) . '</p>'
        . '<div style="font-size:34px;letter-spacing:8px;font-weight:900;background:#172331;border-radius:14px;padding:16px;text-align:center;margin:18px 0">' . $e($code) . '</div>'
        . $btn
        . '<p style="color:#8fa3b8;font-size:13px;line-height:1.5">' . $e($footer) . '</p>'
        . '</div></body></html>';
}
