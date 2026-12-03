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
    $c['smtp_user'] = normalize_email((string)$c['smtp_user']);
    if (!filter_var($to, FILTER_VALIDATE_EMAIL)) throw new RuntimeException('Adresse invalide');
    if ($c['from'] === '') $c['from'] = $c['smtp_user'] ?: 'noreply@' . ($_SERVER['HTTP_HOST'] ?? 'localhost');
    switch ($c['driver']) {
        case 'log':
            $msg = build_message($to, $subject, $text, $html, $c);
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

function smtp_send(string $to, string $message, array $c): void {
    $host = ($c['smtp_secure'] === 'ssl' ? 'ssl://' : '') . $c['smtp_host'];
    $ctx = stream_context_create(['ssl' => ['verify_peer' => true, 'verify_peer_name' => true]]);
    $fp = @stream_socket_client("$host:{$c['smtp_port']}", $errno, $errstr, 15, STREAM_CLIENT_CONNECT, $ctx);
    if (!$fp) throw new RuntimeException("Connexion SMTP impossible : $errstr");
    stream_set_timeout($fp, 15);
    $read = function () use ($fp): array {
        $lines = '';
        while (($line = fgets($fp, 515)) !== false) {
            $lines .= $line;
            if (strlen($line) < 4 || $line[3] === ' ') break;
        }
        return [(int)substr($lines, 0, 3), $lines];
    };
    $cmd = function (string $line, array $expect) use ($fp, $read): string {
        fwrite($fp, $line . "\r\n");
        [$code, $resp] = $read();
        if (!in_array($code, $expect, true)) throw new RuntimeException('SMTP : ' . trim($resp));
        return $resp;
    };
    try {
        [$code, $resp] = $read();
        if ($code !== 220) throw new RuntimeException('SMTP : ' . trim($resp));
        $ehlo = 'EHLO ' . ($_SERVER['SERVER_NAME'] ?? 'localhost');
        $cmd($ehlo, [250]);
        if ($c['smtp_secure'] === 'tls') {
            $cmd('STARTTLS', [220]);
            if (!stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) throw new RuntimeException('STARTTLS a échoué');
            $cmd($ehlo, [250]);
        }
        if ($c['smtp_user'] !== '') {
            $cmd('AUTH LOGIN', [334]);
            $cmd(base64_encode($c['smtp_user']), [334]);
            $cmd(base64_encode($c['smtp_pass']), [235]);
        }
        $cmd('MAIL FROM:<' . $c['from'] . '>', [250]);
        $cmd('RCPT TO:<' . $to . '>', [250, 251]);
        $cmd('DATA', [354]);
        // « dot-stuffing » : une ligne commençant par un point est doublée
        $data = preg_replace('/^\./m', '..', $message);
        $cmd($data . "\r\n.", [250]);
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
