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
    // Origine autorisée pour le développement local (vide en production).
    'dev_origin' => '',
    'timezone' => 'Europe/Zurich',
];
