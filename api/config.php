<?php
/**
 * ALTITUD — Database Configuration
 *
 * En local (Laragon): usa los valores por defecto (root / sin clave / altitud_db).
 * En Spaceship (cPanel): crea el archivo `api/config.local.php` (ignorado por Git)
 * copiando `api/config.local.example.php` con los datos de tu base de datos MySQL.
 */

$localConfigFile = __DIR__ . '/config.local.php';
$local = file_exists($localConfigFile) ? require $localConfigFile : [];

define('DB_HOST', $local['host'] ?? (getenv('DB_HOST') ?: '127.0.0.1'));
define('DB_NAME', $local['name'] ?? (getenv('DB_NAME') ?: 'altitud_db'));
define('DB_USER', $local['user'] ?? (getenv('DB_USER') ?: 'root'));
define('DB_PASS', $local['pass'] ?? (getenv('DB_PASS') ?: ''));
define('DB_CHARSET', 'utf8mb4');

function getDB(): PDO
{
    static $pdo = null;
    if ($pdo !== null) {
        return $pdo;
    }

    $dsn = sprintf('mysql:host=%s;dbname=%s;charset=%s', DB_HOST, DB_NAME, DB_CHARSET);
    $pdo = new PDO($dsn, DB_USER, DB_PASS, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);

    return $pdo;
}
