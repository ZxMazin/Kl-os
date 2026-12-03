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
    // Sur Hostinger : hPanel → E-mails → crée une boîte, ex. noreply@ton-domaine.ch,
    // puis mets son adresse et son mot de passe ci-dessous.
    // Tant que 'driver' vaut 'none', aucun e-mail n'est envoyé et les comptes ne sont pas vérifiés.
    'mail' => [
        'driver'      => 'none',                  // 'smtp' (conseillé), 'mail' (fonction PHP), 'none'
        'from'        => 'noreply@ton-domaine.ch',
        'from_name'   => 'Kléos',
        'smtp_host'   => 'smtp.hostinger.com',
        'smtp_port'   => 465,
        'smtp_secure' => 'ssl',                   // 465 = 'ssl' ; 587 = 'tls'
        'smtp_user'   => 'noreply@ton-domaine.ch',
        'smtp_pass'   => 'MOT_DE_PASSE_DE_LA_BOITE_MAIL',
    ],
    // Exiger la vérification de l'adresse e-mail à l'inscription (si les e-mails sont activés).
    'require_email_verification' => true,
    // Adresse du site pour les liens dans les e-mails (vide = détectée automatiquement).
    'site_url' => '',
    // Origine autorisée pour le développement local (vide en production).
    'dev_origin' => '',
    'timezone' => 'Europe/Zurich',
];
