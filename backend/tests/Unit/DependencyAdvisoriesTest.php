<?php

declare(strict_types=1);

use Composer\InstalledVersions;

/*
|--------------------------------------------------------------------------
| TS-77 — Dependencias sin los avisos de composer audit (2026-10-22)
|--------------------------------------------------------------------------
|
| Mínimos corregidos de cada aviso. Si un `composer update` futuro baja una
| de estas versiones, o el lock vuelve a una vulnerable, la suite queda en rojo.
|
| TS-55 (2026-12-17) sube los mínimos tras 89 avisos en 16 paquetes. Los de
| Symfony piden 8.2.2 porque 8.2.0 y 8.2.1 también son vulnerables. El detalle
| está en docs/specs/TS-55.md §3.2.
|
*/

it('instala el paquete en una versión corregida', function (string $package, string $minimum) {
    expect(version_compare((string) InstalledVersions::getVersion($package), $minimum, '>='))->toBeTrue();
})->with([
    'guzzlehttp/guzzle >= 8.8.1' => ['guzzlehttp/guzzle', '8.8.1'],
    'laravel/framework >= 13.46.0' => ['laravel/framework', '13.46.0'],
    'laravel/mcp >= 1.2.1 (desarrollo)' => ['laravel/mcp', '1.2.1'],
    'laravel/pint >= 1.30.7 (desarrollo)' => ['laravel/pint', '1.30.7'],
    'league/commonmark >= 2.10.9' => ['league/commonmark', '2.10.9'],
    'mtdowling/jmespath.php >= 2.9.4 (PKSA-wwx1-dfzk-vwf1, alto)' => ['mtdowling/jmespath.php', '2.9.4'],
    'nesbot/carbon >= 3.15.2' => ['nesbot/carbon', '3.15.2'],
    'symfony/error-handler >= 8.2.2' => ['symfony/error-handler', '8.2.2'],
    'symfony/filesystem >= 8.1.11' => ['symfony/filesystem', '8.1.11'],
    'symfony/http-foundation >= 8.2.2' => ['symfony/http-foundation', '8.2.2'],
    'symfony/http-kernel >= 8.2.2' => ['symfony/http-kernel', '8.2.2'],
    'symfony/mailer >= 8.2.2' => ['symfony/mailer', '8.2.2'],
    'symfony/mime >= 8.2.2' => ['symfony/mime', '8.2.2'],
    'symfony/psr-http-message-bridge >= 8.2.2 (CVE-2026-149647, crítico)' => ['symfony/psr-http-message-bridge', '8.2.2'],
    'symfony/routing >= 8.2.2' => ['symfony/routing', '8.2.2'],
    'symfony/yaml >= 8.1.11 (desarrollo)' => ['symfony/yaml', '8.1.11'],
    'vlucas/phpdotenv >= 5.8.1' => ['vlucas/phpdotenv', '5.8.1'],
]);
