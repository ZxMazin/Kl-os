<?php
declare(strict_types=1);
// Correction des textes libres par l'API Claude (Anthropic).
// La clé n'est JAMAIS dans le code : variable d'environnement ANTHROPIC_API_KEY
// (ou, sur un hébergement sans variables d'environnement, 'ai' => ['api_key' => …] dans api/config.php, hors Git).
// Appel HTTP direct (cURL PHP) : l'hébergement n'a pas de Composer, donc pas de SDK installable.

// Trois niveaux, à choisir dans api/config.php : 'ai' => ['model' => 'economique' | 'equilibre' | 'premium'].
// Prix indicatifs par million de tokens (entrée / sortie) : Haiku 0,10 $ / 0,50 $ ; Sonnet 2 $ / 10 $ ; Opus 4 $ / 20 $.
// Une correction ≈ 5 000 tokens en entrée et 3 000 à 5 000 en sortie : bien moins d'un centime avec Haiku.
const AI_MODELS = [
    'economique' => ['model' => 'claude-haiku-5-5', 'effort' => 'medium', 'fallback' => false], // pas de repli serveur pour Haiku
    'equilibre'  => ['model' => 'claude-sonnet-5-5', 'effort' => 'medium', 'fallback' => true],
    'premium'    => ['model' => 'claude-opus-5-5', 'effort' => 'medium', 'fallback' => true],
];
const AI_MAX_CHARS = 12000;

function ai_conf(): array {
    $c = config()['ai'] ?? [];
    $tier = (string)($c['model'] ?? 'economique');
    $m = AI_MODELS[$tier] ?? AI_MODELS['economique'];
    return $m + ['tier' => isset(AI_MODELS[$tier]) ? $tier : 'economique', 'limit' => max(1, (int)($c['daily_limit'] ?? 20))];
}

function ai_key(): string {
    $k = getenv('ANTHROPIC_API_KEY');
    if (!$k && isset($_SERVER['ANTHROPIC_API_KEY'])) $k = $_SERVER['ANTHROPIC_API_KEY']; // SetEnv d'Apache
    if (!$k) $k = (string)(config()['ai']['api_key'] ?? '');
    return trim((string)$k);
}
function ai_enabled(): bool { return ai_key() !== '' && function_exists('curl_init'); }

const AI_SUBJECTS = [
    'de' => ['Allemand', "allemand (élève francophone, niveau visé B1 → C1)"],
    'en' => ['Anglais', "anglais (élève francophone, niveau visé B1 → C1)"],
    'fr' => ['Français', "français, langue maternelle (gymnase suisse, 4e année : dissertation, commentaire composé)"],
];

function ai_schema(bool $withFixed = true): array {
    $item = ['type' => 'object', 'additionalProperties' => false,
        'properties' => ['extrait' => ['type' => 'string'], 'correction' => ['type' => 'string'], 'explication' => ['type' => 'string'], 'fiche' => ['type' => 'string']],
        'required' => ['extrait', 'correction', 'explication', 'fiche']];
    $point = ['type' => 'object', 'additionalProperties' => false,
        'properties' => ['point' => ['type' => 'string'], 'conseil' => ['type' => 'string'], 'fiche' => ['type' => 'string']],
        'required' => ['point', 'conseil', 'fiche']];
    return ['type' => 'object', 'additionalProperties' => false,
        'properties' => [
            'note' => ['type' => 'number'],
            'bilan' => ['type' => 'string'],
            'points_forts' => ['type' => 'array', 'items' => ['type' => 'string']],
            'langue' => ['type' => 'array', 'items' => $item],
            'contenu' => ['type' => 'array', 'items' => $point],
            'methode' => ['type' => 'array', 'items' => $point],
        ] + ($withFixed ? ['version_corrigee' => ['type' => 'string']] : []),
        'required' => array_merge(['note', 'bilan', 'points_forts', 'langue', 'contenu', 'methode'], $withFixed ? ['version_corrigee'] : [])];
}

/** Texte corrigé reconstruit à partir des erreurs relevées (évite de faire réécrire tout le texte par l'IA : 2 × plus rapide). */
function ai_apply_fixes(string $text, array $langue): string {
    foreach ($langue as $l) {
        $from = (string)($l['extrait'] ?? '');
        $to = (string)($l['correction'] ?? '');
        if ($from === '' || $from === $to) continue;
        $pos = mb_strpos($text, $from);
        if ($pos !== false) $text = mb_substr($text, 0, $pos) . $to . mb_substr($text, $pos + mb_strlen($from));
    }
    return $text;
}

function ai_correct(): array {
    $u = verified_user();
    if (!ai_enabled()) fail(503, msg("La correction par IA n'est pas configurée sur ce serveur.", 'Die KI-Korrektur ist auf diesem Server nicht eingerichtet.'));
    $b = body();
    $subject = (string)($b['subject'] ?? 'de');
    if (!isset(AI_SUBJECTS[$subject])) fail(400, msg('Langue inconnue.', 'Unbekannte Sprache.'));
    $text = trim((string)($b['text'] ?? ''));
    if (mb_strlen($text) < 20) fail(400, msg('Texte trop court pour être corrigé.', 'Text zu kurz.'));
    if (mb_strlen($text) > AI_MAX_CHARS) fail(400, msg('Texte trop long (12 000 caractères au maximum).', 'Text zu lang (max. 12 000 Zeichen).'));
    $clip = fn($v, int $n) => is_scalar($v) ? mb_substr(trim((string)$v), 0, $n) : '';
    $kind = $clip($b['kind'] ?? 'answer', 30);
    // le texte doit être dans la langue de la section (en allemand, les notes d'analyse peuvent être en français)
    require_lang($text, $subject === 'de' && $kind === 'commentaire' ? ['de', 'fr'] : [$subject]);
    $prompt = $clip($b['prompt'] ?? '', 3000);
    $support = $clip($b['support'] ?? '', 6000);
    $criteria = array_slice(array_map(fn($c) => $clip($c, 300), (array)($b['criteria'] ?? [])), 0, 12);
    $fiches = [];
    foreach (array_slice((array)($b['fiches'] ?? []), 0, 120) as $f) {
        if (is_array($f) && preg_match('/^[a-z0-9-]{1,60}$/', (string)($f['id'] ?? ''))) $fiches[] = $f['id'] . ' — ' . $clip($f['title'] ?? '', 100);
    }

    // limite quotidienne (coût de l'API)
    $day = date('Y-m-d');
    $pdo = db();
    $q = $pdo->prepare('SELECT n FROM ai_usage WHERE user_id = ? AND day = ?');
    $q->execute([$u['id'], $day]);
    $used = (int)($q->fetchColumn() ?: 0);
    $conf = ai_conf();
    if ($used >= $conf['limit'] && $u['role'] !== 'admin') fail(429, msg("Limite de corrections atteinte pour aujourd'hui. Reviens demain !", 'Tageslimit für Korrekturen erreicht.'));

    [$name, $desc] = AI_SUBJECTS[$subject];
    $system = "Tu es un professeur de $desc au gymnase en Suisse romande. Tu corriges le travail écrit d'un élève de 4e année.\n"
        . "Réponds en français (les citations du texte restent dans leur langue). Sois précis, bienveillant et exigeant.\n"
        . "Sépare strictement trois plans :\n"
        . "- « langue » : chaque erreur de langue (grammaire, orthographe, conjugaison, cas, ordre des mots, vocabulaire, ponctuation). « extrait » = le passage fautif copié exactement, « correction » = la forme juste, « explication » = la règle en une ou deux phrases.\n"
        . "- « contenu » : idées, compréhension de l'œuvre ou du sujet, pertinence des arguments et des exemples, exactitude.\n"
        . "- « methode » : structure, respect du genre et de la consigne (introduction, problématique, transitions, citation → procédé → effet → interprétation, etc.).\n"
        . "Le champ « fiche » doit contenir l'identifiant exact d'une fiche de cours de la liste ci-dessous si une fiche correspond, sinon une chaîne vide.\n"
        . "« note » : note suisse de 1 à 6 (demi-points autorisés, 4 = suffisant), en tenant compte du niveau attendu.\n"
        . "« extrait » doit être copié EXACTEMENT du texte (court : quelques mots), pour qu'on puisse le remplacer par la correction.\n"
        . "Sois concis : explications d'une phrase, au plus 4 points de contenu et 4 de méthode.\n"
        . "Limite-toi aux 12 erreurs de langue les plus importantes si le texte en contient beaucoup.\n"
        . "Fiches de cours disponibles :\n" . ($fiches ? implode("\n", $fiches) : '(aucune)');
    $user = "Matière : $name\nType de travail : $kind\n"
        . ($prompt ? "Consigne :\n$prompt\n" : '')
        . ($support ? "Texte support :\n$support\n" : '')
        . ($criteria ? "Critères d'évaluation :\n- " . implode("\n- ", $criteria) . "\n" : '')
        . "\nTexte de l'élève :\n<<<\n$text\n>>>";

    $payload = [
        'model' => $conf['model'],
        'max_tokens' => 10000, // plafond : réflexion + correction JSON
        // effort bas et pas de texte réécrit : la réponse arrive bien plus vite
        // (sinon l'hébergeur peut couper la requête avant la fin et la correction échoue)
        'output_config' => ['effort' => 'low', 'format' => ['type' => 'json_schema', 'schema' => ai_schema(false)]],
        'system' => $system,
        'messages' => [['role' => 'user', 'content' => $user]],
    ];
    // si le modèle refuse ou est indisponible, l'API relance la demande sur un modèle de secours
    if ($conf['fallback']) $payload['fallbacks'] = 'default';
    $t0 = microtime(true);
    $out = ai_call($payload, ai_headers($conf['fallback']), $u['role'] === 'admin');
    $sec = (int)round(microtime(true) - $t0);
    if ($sec > 25) ai_log("correction lente : {$sec} s ({$conf['model']}, " . mb_strlen($text) . ' caractères)');
    $out['langue'] = is_array($out['langue'] ?? null) ? $out['langue'] : [];
    $out['version_corrigee'] = ai_apply_fixes($text, $out['langue']);

    $pdo->prepare('DELETE FROM ai_usage WHERE user_id = ? AND day = ?')->execute([$u['id'], $day]);
    $pdo->prepare('INSERT INTO ai_usage (user_id, day, n) VALUES (?, ?, ?)')->execute([$u['id'], $day, $used + 1]);
    return ['correction' => $out, 'remaining' => max(0, $conf['limit'] - $used - 1), 'tier' => $conf['tier']];
}

/** Journal des erreurs de l'IA dans api/data/ai-errors.log (jamais servi : voir .htaccess).
 *  Hostinger désactive log_errors : sans ce fichier, la cause d'un échec serait invisible. */
function ai_log(string $line): void {
    error_log('[kleos] ' . $line);
    $dir = __DIR__ . '/data';
    if (!is_dir($dir)) @mkdir($dir, 0750, true);
    $f = $dir . '/ai-errors.log';
    if (is_file($f) && filesize($f) > 200_000) @rename($f, $f . '.old');
    @file_put_contents($f, date('Y-m-d H:i:s') . ' ' . str_replace(["\r", "\n"], ' ', $line) . "\n", FILE_APPEND | LOCK_EX);
}

/** Dernières lignes du journal (pour l'admin). */
function ai_log_tail(int $n = 15): array {
    $f = __DIR__ . '/data/ai-errors.log';
    if (!is_file($f)) return [];
    $lines = file($f, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [];
    return array_slice($lines, -$n);
}

/** Traduit une erreur de l'API Anthropic en message clair (l'admin voit en plus le détail technique). */
function ai_error_message(int $status, string $type, string $detail, bool $admin): string {
    $d = strtolower($detail);
    if ($status === 401 || $type === 'authentication_error') {
        $m = msg("La clé de l'API IA est refusée (invalide ou révoquée). L'administrateur doit vérifier ANTHROPIC_API_KEY ou 'api_key' dans api/config.php.", 'Der KI-Schlüssel wurde abgelehnt.');
    } elseif (str_contains($d, 'credit balance') || str_contains($d, 'billing') || $type === 'billing_error') {
        $m = msg("Le compte Anthropic n'a plus de crédit. L'administrateur doit en ajouter dans la console Anthropic (Plans & Billing).", 'Das KI-Konto hat kein Guthaben mehr.');
    } elseif ($status === 403 || $type === 'permission_error') {
        $m = msg("La clé de l'API IA n'a pas accès à ce modèle.", 'Der KI-Schlüssel hat keinen Zugriff auf dieses Modell.');
    } elseif ($status === 404 || $type === 'not_found_error') {
        $m = msg("Le modèle d'IA demandé n'existe pas pour cette clé.", 'Das KI-Modell wurde nicht gefunden.');
    } elseif ($status === 429 || $type === 'rate_limit_error') {
        $m = msg("Trop de demandes envoyées à l'IA en même temps. Réessaie dans une minute.", 'Zu viele Anfragen an die KI. Versuch es in einer Minute erneut.');
    } elseif ($status === 529 || $status >= 500 || $type === 'overloaded_error' || $type === 'api_error') {
        $m = msg("Le service IA est surchargé en ce moment. Réessaie dans un instant.", 'Der KI-Dienst ist überlastet. Versuch es gleich nochmal.');
    } elseif ($status === 413 || $type === 'request_too_large') {
        $m = msg('Texte trop long pour le service IA.', 'Text zu lang für den KI-Dienst.');
    } else {
        $m = msg("Le service IA a refusé la demande.", 'Die KI hat die Anfrage abgelehnt.');
    }
    if ($admin && $detail !== '') $m .= ' [' . $status . ($type ? " $type" : '') . ' : ' . mb_substr($detail, 0, 300) . ']';
    return $m;
}

/** Envoie la requête (avec nouvelle tentative si le service est surchargé) ; renvoie [statut, corps brut, erreur cURL]. */
function ai_http(array $payload, array $headers): array {
    $body = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    if ($body === false) fail(400, msg('Texte illisible (encodage).', 'Unlesbarer Text (Kodierung).'));
    $url = rtrim((string)(config()['ai']['base_url'] ?? 'https://api.anthropic.com'), '/') . '/v1/messages';
    @set_time_limit(300);
    $tries = 0;
    $t0 = microtime(true);
    while (true) {
        $tries++;
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 15,
            CURLOPT_TIMEOUT => 150,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_POSTFIELDS => $body,
        ]);
        $raw = curl_exec($ch);
        $status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $err = curl_error($ch);
        curl_close($ch);
        // nouvel essai seulement si l'échec est rapide (surcharge passagère), jamais après une longue attente
        $retry = ($raw === false || $status === 429 || $status === 529 || $status >= 500) && microtime(true) - $t0 < 40;
        if (!$retry || $tries >= 3) return [$status, $raw === false ? null : (string)$raw, $err];
        ai_log("tentative $tries échouée ($status $err), nouvel essai");
        usleep($tries * 1_500_000);
    }
}

/** Appel à l'API Messages ; renvoie la réponse JSON (sortie structurée) décodée. */
function ai_call(array $payload, array $headers, bool $admin = false): array {
    [$status, $raw, $err] = ai_http($payload, $headers);
    if ($raw === null) {
        ai_log("pas de réponse ({$payload['model']}) : $err");
        fail(502, msg('Le service IA ne répond pas. Réessaie plus tard.', 'Der KI-Dienst antwortet nicht.') . ($admin && $err ? " [$err]" : ''));
    }
    $res = json_decode($raw, true);
    if ($status !== 200 || !is_array($res)) {
        $type = (string)($res['error']['type'] ?? '');
        $detail = (string)($res['error']['message'] ?? mb_substr($raw, 0, 300));
        ai_log("HTTP $status ({$payload['model']}) $type : " . mb_substr($detail, 0, 500));
        fail($status === 429 ? 429 : 502, ai_error_message($status, $type, $detail, $admin));
    }
    $stop = (string)($res['stop_reason'] ?? '');
    if ($stop === 'refusal') fail(422, msg("L'IA a refusé ce message.", 'Die KI hat diesen Text abgelehnt.'));
    if ($stop === 'max_tokens') {
        ai_log("réponse coupée (max_tokens, {$payload['model']})");
        fail(502, msg('Réponse trop longue, interrompue. Essaie avec un texte plus court.', 'Antwort abgebrochen (zu lang).'));
    }
    $json = '';
    foreach ($res['content'] ?? [] as $blk) if (($blk['type'] ?? '') === 'text') $json .= $blk['text'];
    $out = json_decode(trim($json), true);
    if (!is_array($out) && preg_match('/\{.*\}/s', $json, $mm)) $out = json_decode($mm[0], true); // texte autour du JSON
    if (!is_array($out)) {
        ai_log("réponse illisible ($stop, {$payload['model']}) : " . mb_substr($json, 0, 300));
        fail(502, msg('Réponse de l’IA illisible. Réessaie.', 'Unlesbare Antwort.'));
    }
    return $out;
}

/** En-têtes communs des appels à l'API. */
function ai_headers(bool $fallback): array {
    $h = ['Content-Type: application/json', 'x-api-key: ' . ai_key(), 'anthropic-version: 2026-10-21'];
    if ($fallback) $h[] = 'anthropic-beta: server-side-fallback-2026-07-01';
    return $h;
}

// ---------- Langue du texte ----------
// Même méthode que l'app (app/src/lib/langdetect.ts) : mots fréquents propres à chaque langue.
function lang_scores(string $text): array {
    static $lists = null;
    if ($lists === null) {
        $w = json_decode((string)@file_get_contents(__DIR__ . '/langwords.json'), true) ?: [];
        $lists = [];
        foreach (['de', 'en', 'fr'] as $l) $lists[$l] = array_flip($w[$l] ?? []);
    }
    $s = ['de' => 0.0, 'en' => 0.0, 'fr' => 0.0];
    foreach (preg_split('/[^\p{L}]+/u', mb_strtolower($text), -1, PREG_SPLIT_NO_EMPTY) ?: [] as $word) {
        foreach ($lists as $l => $set) if (isset($set[$word])) $s[$l] += 1;
        if (preg_match('/[äöüß]/u', $word)) $s['de'] += 0.5;
        elseif (preg_match('/[éèêëàâçùûîïôœ]/u', $word)) $s['fr'] += 0.5;
    }
    return $s;
}

/** Refuse un texte manifestement écrit dans une autre langue que celles permises. */
function require_lang(string $text, array $allowed): void {
    $s = lang_scores($text);
    if (array_sum($s) < 4) return; // trop court pour juger
    arsort($s);
    $best = (string)array_key_first($s);
    if (in_array($best, $allowed, true)) return;
    foreach ($allowed as $l) if ($s[$l] >= $s[$best] * 0.5) return; // texte mélangé (citations)
    $names = ['de' => msg('allemand', 'Deutsch'), 'en' => msg('anglais', 'Englisch'), 'fr' => msg('français', 'Französisch')];
    $want = implode(msg(' ou ', ' oder '), array_map(fn($l) => $names[$l], $allowed));
    fail(400, msg("Ce texte semble écrit en {$names[$best]}. Ici, il faut écrire en $want.", "Dieser Text scheint auf {$names[$best]} zu sein. Hier bitte auf $want schreiben."));
}

// ---------- Discussion avec l'IA (oral ou écrit) ----------
// Toujours le modèle économique (réponses courtes et nombreuses), sauf 'chat_model' dans config.php.
const AI_CHAT_LANG = ['de' => 'allemand', 'en' => 'anglais', 'fr' => 'français'];

function ai_chat_conf(): array {
    $c = config()['ai'] ?? [];
    $tier = (string)($c['chat_model'] ?? 'economique');
    $m = AI_MODELS[$tier] ?? AI_MODELS['economique'];
    return $m + ['limit' => max(1, (int)($c['chat_daily_limit'] ?? 150))];
}

function ai_chat_turn_schema(): array {
    $item = ['type' => 'object', 'additionalProperties' => false,
        'properties' => ['extrait' => ['type' => 'string'], 'correction' => ['type' => 'string'], 'explication' => ['type' => 'string']],
        'required' => ['extrait', 'correction', 'explication']];
    return ['type' => 'object', 'additionalProperties' => false,
        'properties' => ['reponse' => ['type' => 'string'], 'corrections' => ['type' => 'array', 'items' => $item], 'fin' => ['type' => 'boolean']],
        'required' => ['reponse', 'corrections', 'fin']];
}

function ai_chat(): array {
    $u = verified_user();
    if (!ai_enabled()) fail(503, msg("L'IA n'est pas configurée sur ce serveur.", 'Die KI ist auf diesem Server nicht eingerichtet.'));
    $b = body();
    $subject = (string)($b['subject'] ?? 'de');
    if (!isset(AI_CHAT_LANG[$subject])) fail(400, msg('Langue inconnue.', 'Unbekannte Sprache.'));
    $clip = fn($v, int $n) => is_scalar($v) ? mb_substr(trim((string)$v), 0, $n) : '';
    $mode = ($b['mode'] ?? 'turn') === 'bilan' ? 'bilan' : 'turn';
    $sc = (array)($b['scenario'] ?? []);
    $title = $clip($sc['title'] ?? '', 120);
    $role = $clip($sc['role'] ?? '', 800);
    $goal = $clip($sc['goal'] ?? '', 800);
    $level = preg_match('/^[ABC][12]$/', (string)($sc['level'] ?? '')) ? $sc['level'] : 'B2';
    $msgs = [];
    foreach (array_slice((array)($b['messages'] ?? []), -40) as $m) {
        if (!is_array($m)) continue;
        $r = ($m['role'] ?? '') === 'assistant' ? 'assistant' : 'user';
        $t = $clip($m['text'] ?? '', 1500);
        if ($t !== '') $msgs[] = ['role' => $r, 'text' => $t];
    }
    $nUser = count(array_filter($msgs, fn($m) => $m['role'] === 'user'));
    if ($nUser < 1) fail(400, msg('Aucun message.', 'Keine Nachricht.'));
    if ($mode === 'turn') {
        // la réponse de l'élève doit être dans la langue travaillée, et c'est à lui de parler
        while ($msgs && end($msgs)['role'] === 'assistant') array_pop($msgs);
        require_lang(end($msgs)['text'], [$subject]);
    }

    $conf = ai_chat_conf();
    $day = date('Y-m-d');
    $pdo = db();
    $q = $pdo->prepare('SELECT n FROM ai_chat_usage WHERE user_id = ? AND day = ?');
    $q->execute([$u['id'], $day]);
    $used = (int)($q->fetchColumn() ?: 0);
    if ($used >= $conf['limit'] && $u['role'] !== 'admin') fail(429, msg("Limite de discussion atteinte pour aujourd'hui. Reviens demain !", 'Tageslimit für Gespräche erreicht.'));

    $lang = AI_CHAT_LANG[$subject];
    $ctx = "Situation : $title\nTon rôle : $role\nObjectif pour l'élève : $goal\nNiveau de l'élève : $level (CECR).";

    if ($mode === 'turn') {
        $corr = !empty($b['corrections']);
        $system = "Tu es le partenaire de conversation d'un élève francophone de gymnase (Suisse) qui s'entraîne à l'oral.\n$ctx\n"
            . "Règles :\n- Dans « reponse », parle UNIQUEMENT en $lang, comme dans une vraie conversation orale, adapté au niveau $level.\n"
            . "- Réponses courtes : 1 à 3 phrases (60 mots au maximum), qui réagissent précisément à ce que l'élève vient de dire, puis une question ou une relance pour le faire parler davantage (demande des exemples, des justifications ; contredis-le parfois poliment pour le faire argumenter).\n"
            . "- Reste dans ton rôle et dans le sujet ; si l'élève s'en éloigne, ramène-le gentiment.\n"
            . "- Ne corrige jamais dans « reponse ».\n"
            . ($corr
                ? "- Dans « corrections », relève au maximum les 2 erreurs de langue les plus importantes du DERNIER message de l'élève (extrait exact, forme correcte, explication courte en français). Ignore la ponctuation et les majuscules : le texte vient souvent de la reconnaissance vocale. Tableau vide s'il n'y a pas d'erreur.\n"
                : "- « corrections » : toujours un tableau vide.\n")
            . "- « fin » : true seulement quand la discussion a fait le tour du sujet (en général après 8 à 12 réponses de l'élève) ; dans ce cas, « reponse » conclut chaleureusement la discussion."
            . ($nUser >= 14 ? "\n- La discussion est déjà longue : conclus maintenant (fin = true)." : '');
        $messages = [];
        foreach ($msgs as $m) $messages[] = ['role' => $m['role'], 'content' => $m['text']];
        // l'API attend un premier message de l'utilisateur
        if ($messages[0]['role'] === 'assistant') array_unshift($messages, ['role' => 'user', 'content' => '(début de la discussion)']);
        $payload = [
            'model' => $conf['model'],
            'max_tokens' => 3000,
            'output_config' => ['effort' => 'low', 'format' => ['type' => 'json_schema', 'schema' => ai_chat_turn_schema()]],
            'system' => $system,
            'messages' => $messages,
        ];
    } else {
        $fiches = [];
        foreach (array_slice((array)($b['fiches'] ?? []), 0, 120) as $f) {
            if (is_array($f) && preg_match('/^[a-z0-9-]{1,60}$/', (string)($f['id'] ?? ''))) $fiches[] = $f['id'] . ' — ' . $clip($f['title'] ?? '', 100);
        }
        $transcript = '';
        foreach ($msgs as $m) $transcript .= ($m['role'] === 'user' ? 'ÉLÈVE : ' : 'PARTENAIRE : ') . $m['text'] . "\n";
        $system = "Tu es un professeur de $lang au gymnase en Suisse romande. Tu fais le bilan d'une discussion orale entre un élève et un partenaire de conversation.\n$ctx\n"
            . "Évalue UNIQUEMENT les interventions de l'élève. Réponds en français (les citations restent dans leur langue).\n"
            . "Le texte de l'élève vient de la reconnaissance vocale : ignore la ponctuation, les majuscules et les mots manifestement mal reconnus.\n"
            . "- « langue » : les erreurs de langue les plus importantes (15 au maximum), extrait exact, correction, explication.\n"
            . "- « contenu » : qualité des idées, pertinence, exemples, connaissance du sujet ou de l'œuvre.\n"
            . "- « methode » : communication orale (développer ses réponses, argumenter, relancer, vocabulaire varié, connecteurs).\n"
            . "- « fiche » : identifiant exact d'une fiche de la liste ci-dessous si elle correspond, sinon chaîne vide.\n"
            . "- « note » : note suisse de 1 à 6 (demi-points), 4 = suffisant, selon le niveau $level.\n"
            . "- « version_corrigee » : les interventions de l'élève corrigées (langue seulement), une par ligne.\n"
            . "Fiches de cours disponibles :\n" . ($fiches ? implode("\n", $fiches) : '(aucune)');
        $payload = [
            'model' => $conf['model'],
            'max_tokens' => 10000,
            'output_config' => ['effort' => 'medium', 'format' => ['type' => 'json_schema', 'schema' => ai_schema()]],
            'system' => $system,
            'messages' => [['role' => 'user', 'content' => "Transcription de la discussion :\n<<<\n$transcript>>>"]],
        ];
    }
    if ($conf['fallback']) $payload['fallbacks'] = 'default';
    $out = ai_call($payload, ai_headers($conf['fallback']), $u['role'] === 'admin');

    $pdo->prepare('DELETE FROM ai_chat_usage WHERE user_id = ? AND day = ?')->execute([$u['id'], $day]);
    $pdo->prepare('INSERT INTO ai_chat_usage (user_id, day, n) VALUES (?, ?, ?)')->execute([$u['id'], $day, $used + 1]);
    return $mode === 'turn' ? ['turn' => $out, 'remaining' => max(0, $conf['limit'] - $used - 1)] : ['correction' => $out];
}

// ---------- Test de l'IA (admin) ----------
/** Envoie une toute petite demande à l'API et renvoie le résultat brut, pour diagnostiquer la configuration. */
function admin_test_ai(): array {
    require_admin();
    $key = ai_key();
    $conf = ai_conf();
    $summary = [
        'keySet' => $key !== '',
        'keyLooksValid' => str_starts_with($key, 'sk-ant-'),
        'keySource' => getenv('ANTHROPIC_API_KEY') ? 'env' : (isset($_SERVER['ANTHROPIC_API_KEY']) ? 'server' : ($key !== '' ? 'config.php' : '')),
        'keyEnd' => $key !== '' ? '…' . substr($key, -4) : '',
        'curl' => function_exists('curl_init'),
        'model' => $conf['model'],
        'chatModel' => ai_chat_conf()['model'],
        'php' => PHP_VERSION,
    ];
    if (!$summary['keySet'] || !$summary['curl']) {
        return ['ok' => false, 'config' => $summary, 'error' => !$summary['curl'] ? msg("L'extension PHP cURL est absente.", 'PHP-cURL fehlt.') : msg("Aucune clé d'API n'est configurée.", 'Kein API-Schlüssel konfiguriert.'), 'log' => ai_log_tail()];
    }
    $t0 = microtime(true);
    [$status, $raw, $err] = ai_http([
        'model' => $summary['chatModel'],
        'max_tokens' => 400,
        'output_config' => ['effort' => 'low'],
        'messages' => [['role' => 'user', 'content' => 'Réponds seulement : OK']],
    ], ai_headers(false));
    $ms = (int)round((microtime(true) - $t0) * 1000);
    $res = is_string($raw) ? json_decode($raw, true) : null;
    if ($status === 200 && is_array($res)) {
        $text = '';
        foreach ($res['content'] ?? [] as $blk) if (($blk['type'] ?? '') === 'text') $text .= $blk['text'];
        return ['ok' => true, 'config' => $summary, 'status' => $status, 'ms' => $ms, 'model' => $res['model'] ?? '', 'reply' => mb_substr($text, 0, 200), 'log' => ai_log_tail()];
    }
    $type = (string)($res['error']['type'] ?? '');
    $detail = (string)($res['error']['message'] ?? ($raw === null ? $err : mb_substr((string)$raw, 0, 300)));
    ai_log("test admin : HTTP $status $type : $detail");
    return ['ok' => false, 'config' => $summary, 'status' => $status, 'ms' => $ms, 'error' => ai_error_message($status, $type, $detail, true), 'log' => ai_log_tail()];
}
