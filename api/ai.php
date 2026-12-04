<?php
declare(strict_types=1);
// Correction des textes libres par l'API Claude (Anthropic).
// La clé n'est JAMAIS dans le code : variable d'environnement ANTHROPIC_API_KEY
// (ou, sur un hébergement sans variables d'environnement, 'ai' => ['api_key' => …] dans api/config.php, hors Git).
// Appel HTTP direct (cURL PHP) : l'hébergement n'a pas de Composer, donc pas de SDK installable.

const AI_MODEL = 'claude-opus-5-5';
const AI_MAX_CHARS = 12000;
const AI_DAILY_LIMIT = 40; // corrections par élève et par jour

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

function ai_schema(): array {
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
            'version_corrigee' => ['type' => 'string'],
        ],
        'required' => ['note', 'bilan', 'points_forts', 'langue', 'contenu', 'methode', 'version_corrigee']];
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
    $clip = fn($v, int $n) => mb_substr(trim((string)$v), 0, $n);
    $kind = $clip($b['kind'] ?? 'answer', 30);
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
    if ($used >= AI_DAILY_LIMIT && $u['role'] !== 'admin') fail(429, msg("Limite de corrections atteinte pour aujourd'hui. Reviens demain !", 'Tageslimit für Korrekturen erreicht.'));

    [$name, $desc] = AI_SUBJECTS[$subject];
    $system = "Tu es un professeur de $desc au gymnase en Suisse romande. Tu corriges le travail écrit d'un élève de 4e année.\n"
        . "Réponds en français (les citations du texte restent dans leur langue). Sois précis, bienveillant et exigeant.\n"
        . "Sépare strictement trois plans :\n"
        . "- « langue » : chaque erreur de langue (grammaire, orthographe, conjugaison, cas, ordre des mots, vocabulaire, ponctuation). « extrait » = le passage fautif copié exactement, « correction » = la forme juste, « explication » = la règle en une ou deux phrases.\n"
        . "- « contenu » : idées, compréhension de l'œuvre ou du sujet, pertinence des arguments et des exemples, exactitude.\n"
        . "- « methode » : structure, respect du genre et de la consigne (introduction, problématique, transitions, citation → procédé → effet → interprétation, etc.).\n"
        . "Le champ « fiche » doit contenir l'identifiant exact d'une fiche de cours de la liste ci-dessous si une fiche correspond, sinon une chaîne vide.\n"
        . "« note » : note suisse de 1 à 6 (demi-points autorisés, 4 = suffisant), en tenant compte du niveau attendu.\n"
        . "« version_corrigee » : le texte de l'élève avec les seules corrections de langue (sans réécrire ses idées).\n"
        . "Limite-toi aux 15 erreurs de langue les plus importantes si le texte en contient beaucoup.\n"
        . "Fiches de cours disponibles :\n" . ($fiches ? implode("\n", $fiches) : '(aucune)');
    $user = "Matière : $name\nType de travail : $kind\n"
        . ($prompt ? "Consigne :\n$prompt\n" : '')
        . ($support ? "Texte support :\n$support\n" : '')
        . ($criteria ? "Critères d'évaluation :\n- " . implode("\n- ", $criteria) . "\n" : '')
        . "\nTexte de l'élève :\n<<<\n$text\n>>>";

    $payload = [
        'model' => AI_MODEL,
        'max_tokens' => 16000,
        'output_config' => ['effort' => 'medium', 'format' => ['type' => 'json_schema', 'schema' => ai_schema()]],
        'fallbacks' => 'default',
        'system' => $system,
        'messages' => [['role' => 'user', 'content' => $user]],
    ];
    $ch = curl_init('https://api.anthropic.com/v1/messages');
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 170,
        CURLOPT_HTTPHEADER => [
            'Content-Type: application/json',
            'x-api-key: ' . ai_key(),
            'anthropic-version: 2026-10-21',
            'anthropic-beta: server-side-fallback-2026-07-01',
        ],
        CURLOPT_POSTFIELDS => json_encode($payload, JSON_UNESCAPED_UNICODE),
    ]);
    @set_time_limit(180);
    $raw = curl_exec($ch);
    $status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $err = curl_error($ch);
    curl_close($ch);
    if ($raw === false) { error_log('[kleos] IA : ' . $err); fail(502, msg('Le service de correction ne répond pas. Réessaie plus tard.', 'Der Korrekturdienst antwortet nicht.')); }
    $res = json_decode((string)$raw, true);
    if ($status !== 200 || !is_array($res)) {
        error_log('[kleos] IA ' . $status . ' : ' . substr((string)$raw, 0, 500));
        fail(502, msg('La correction a échoué (service IA). Réessaie dans un moment.', 'Die Korrektur ist fehlgeschlagen.'));
    }
    if (($res['stop_reason'] ?? '') === 'refusal') fail(422, msg("Le correcteur a refusé ce texte.", 'Der Korrektor hat diesen Text abgelehnt.'));
    $json = '';
    foreach ($res['content'] ?? [] as $blk) if (($blk['type'] ?? '') === 'text') $json .= $blk['text'];
    $out = json_decode($json, true);
    if (!is_array($out)) fail(502, msg('Réponse du correcteur illisible. Réessaie.', 'Unlesbare Antwort.'));

    $pdo->prepare('DELETE FROM ai_usage WHERE user_id = ? AND day = ?')->execute([$u['id'], $day]);
    $pdo->prepare('INSERT INTO ai_usage (user_id, day, n) VALUES (?, ?, ?)')->execute([$u['id'], $day, $used + 1]);
    return ['correction' => $out, 'remaining' => max(0, AI_DAILY_LIMIT - $used - 1)];
}
