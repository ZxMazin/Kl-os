<?php
// Faux serveur de l'API Anthropic pour les tests (scripts/test-ai.sh) : aucune vraie clé, aucun coût.
$body = json_decode(file_get_contents('php://input'), true) ?: [];
$raw = json_encode($body, JSON_UNESCAPED_UNICODE);
header('Content-Type: application/json');
if (($_SERVER['HTTP_X_API_KEY'] ?? '') !== 'sk-ant-test') {
    http_response_code(401);
    echo json_encode(['type' => 'error', 'error' => ['type' => 'authentication_error', 'message' => 'invalid x-api-key']]);
    exit;
}
if (str_contains($raw, 'PLUS-DE-CREDIT')) {
    http_response_code(400);
    echo json_encode(['type' => 'error', 'error' => ['type' => 'invalid_request_error', 'message' => 'Your credit balance is too low to access the Anthropic API.']]);
    exit;
}
if (str_contains($raw, 'SURCHARGE')) {
    http_response_code(529);
    echo json_encode(['type' => 'error', 'error' => ['type' => 'overloaded_error', 'message' => 'Overloaded']]);
    exit;
}
$props = $body['output_config']['format']['schema']['properties'] ?? [];
if (isset($props['reponse'])) $out = json_encode(['reponse' => 'Interesting! Why do you think so?', 'corrections' => [], 'fin' => false]);
elseif (isset($props['note'])) $out = json_encode(['note' => 4.5, 'bilan' => 'Bien.', 'points_forts' => ['Clair'], 'langue' => [], 'contenu' => [], 'methode' => [], 'version_corrigee' => 'ok']);
else $out = 'OK';
echo json_encode(['id' => 'msg_test', 'type' => 'message', 'role' => 'assistant', 'model' => $body['model'] ?? '', 'stop_reason' => 'end_turn',
    'content' => [['type' => 'thinking', 'thinking' => '', 'signature' => 'x'], ['type' => 'text', 'text' => $out]]]);
