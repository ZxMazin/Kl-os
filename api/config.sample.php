<?php
// Copie ce fichier en « config.php » (même dossier) et remplis les valeurs.
// Sur Hostinger : hPanel → Bases de données → MySQL → crée une base et un utilisateur.
// config.php n'est jamais servi au navigateur (voir .htaccess) et n'est pas dans Git.
return [
    'db' => [
        'driver' => 'mysql',          // 'mysql' (Hostinger) ou 'sqlite' (test local)
        'host'   => 'localhost',
        'name'   => 'u123456789_kleos',
        'user'   => 'u123456789_kleos',
        'pass'   => 'MOT_DE_PASSE_MYSQL',
        // 'path' => __DIR__ . '/data/kleos.sqlite',   // pour sqlite
    ],
    // Inscription ouverte à tous (true) ou seulement via un code d'invitation.
    'open_registration' => true,
    'invite_code' => '',              // ex. 'gymnase-4B' ; vide = pas de code demandé
    // ---------- E-mails (vérification des comptes, mot de passe oublié) ----------
    // Sur Hostinger : hPanel → E-mails → crée une boîte, ex. noreply@kléos.org,
    // puis mets son adresse et son mot de passe ci-dessous.
    // kléos.org peut aussi s'écrire xn--klos-cpa.org (même domaine) : les deux fonctionnent.
    // Tant que 'driver' vaut 'none', aucun e-mail n'est envoyé et les comptes ne sont pas vérifiés.
    'mail' => [
        'driver'      => 'none',                  // 'smtp' (conseillé), 'mail' (fonction PHP), 'none'
        'from'        => 'noreply@kléos.org',
        'from_name'   => 'Kléos',
        'smtp_host'   => 'smtp.hostinger.com',
        'smtp_port'   => 465,
        'smtp_secure' => 'ssl',                   // 465 = 'ssl' ; 587 = 'tls'
        'smtp_user'   => 'noreply@kléos.org',
        'smtp_pass'   => 'MOT_DE_PASSE_DE_LA_BOITE_MAIL',
    ],
    // Exiger la vérification de l'adresse e-mail à l'inscription (si les e-mails sont activés).
    'require_email_verification' => true,
    // Double authentification : code par e-mail à la connexion sur un nouvel appareil (comptes avec e-mail confirmé).
    'two_factor' => true,
    // Adresse du site pour les liens dans les e-mails (vide = détectée automatiquement).
    // Le domaine accentué est accepté : il est converti en xn--klos-cpa.org.
    'site_url' => 'https://kléos.org',
    // Origine autorisée pour le développement local (vide en production).
    'dev_origin' => '',
    'timezone' => 'Europe/Zurich',
    // ---------- Correction des textes par IA (API Claude d'Anthropic) ----------
    // De préférence, mets la clé dans la variable d'environnement ANTHROPIC_API_KEY du serveur.
    // Si ton hébergement ne le permet pas, mets-la ici (ce fichier n'est jamais dans Git ni servi au navigateur).
    // 'model' : 'economique' (Claude Haiku, par défaut, quelques dixièmes de centime par correction),
    //          'equilibre' (Claude Sonnet, ~20× plus cher, analyse plus fine) ou 'premium' (Claude Opus, ~40× plus cher).
    // 'daily_limit' : corrections par élève et par jour (20 par défaut).
    // Discussion avec l'IA : toujours 'economique' (Haiku) sauf 'chat_model' ; 'chat_daily_limit' = messages
    // par élève et par jour (150 par défaut ; une discussion ≈ 10 à 15 messages + 1 bilan).
    // 'ai' => ['api_key' => 'sk-ant-…', 'model' => 'economique', 'daily_limit' => 20],
];
