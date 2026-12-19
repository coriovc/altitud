<?php
/**
 * ALTITUD POS & INVENTORY — REST JSON API (PHP 8 + PDO MySQL)
 */

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate');

require_once __DIR__ . '/config.php';

function jsonResponse(array $payload, int $status = 200): void
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

function getJsonBody(): array
{
    $raw = file_get_contents('php://input');
    if (!$raw) {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function makeGarmentSvg(string $bg, string $shirtColor, string $accentColor, string $label): string
{
    $svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320">'
        . '<rect width="320" height="320" rx="28" fill="' . $bg . '"/>'
        . '<path d="M96 76 L132 58 Q160 72 188 58 L224 76 L254 118 L226 138 L210 118 L210 254 Q210 264 200 264 L120 264 Q110 264 110 254 L110 118 L94 138 L66 118 Z" fill="' . $shirtColor . '"/>'
        . '<path d="M132 58 Q160 80 188 58" fill="none" stroke="' . $accentColor . '" stroke-width="6" stroke-linecap="round"/>'
        . '<rect x="128" y="138" width="64" height="10" rx="5" fill="' . $accentColor . '" opacity="0.85"/>'
        . '<text x="160" y="294" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="700" fill="#0F2F2F" opacity="0.6">' . htmlspecialchars($label, ENT_XML1) . '</text>'
        . '</svg>';
    return 'data:image/svg+xml;utf8,' . rawurlencode($svg);
}

function ensureSchemaAndSeed(PDO $pdo): void
{
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `products` (
          `id` VARCHAR(64) NOT NULL PRIMARY KEY,
          `barcode` VARCHAR(80) NOT NULL UNIQUE,
          `name` VARCHAR(180) NOT NULL,
          `price` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
          `size` VARCHAR(80) NOT NULL,
          `sizes` TEXT NULL,
          `stock` INT NOT NULL DEFAULT 0,
          `color` VARCHAR(80) NOT NULL,
          `gender` ENUM('Masculino', 'Femenino') NOT NULL DEFAULT 'Masculino',
          `image` MEDIUMTEXT NULL,
          `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    ");

    // Migración automática si la tabla ya existía sin columna `sizes` o `description`
    $colCheck = $pdo->query("SHOW COLUMNS FROM `products` LIKE 'sizes'")->fetch();
    if (!$colCheck) {
        $pdo->exec("ALTER TABLE `products` MODIFY `size` VARCHAR(80) NOT NULL");
        $pdo->exec("ALTER TABLE `products` ADD COLUMN `sizes` TEXT NULL AFTER `size`");
    }
    $descCheck = $pdo->query("SHOW COLUMNS FROM `products` LIKE 'description'")->fetch();
    if (!$descCheck) {
        $pdo->exec("ALTER TABLE `products` ADD COLUMN `description` TEXT NULL AFTER `gender`");
    }

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `clients` (
          `id` VARCHAR(64) NOT NULL PRIMARY KEY,
          `cedula` VARCHAR(40) NOT NULL UNIQUE,
          `first_name` VARCHAR(100) NOT NULL,
          `last_name` VARCHAR(100) NOT NULL,
          `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `sales` (
          `id` VARCHAR(64) NOT NULL PRIMARY KEY,
          `client_id` VARCHAR(64) NOT NULL,
          `client_cedula` VARCHAR(40) NOT NULL,
          `client_first_name` VARCHAR(100) NOT NULL,
          `client_last_name` VARCHAR(100) NOT NULL,
          `total` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
          `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `sale_items` (
          `id` INT AUTO_INCREMENT PRIMARY KEY,
          `sale_id` VARCHAR(64) NOT NULL,
          `product_id` VARCHAR(64) NOT NULL,
          `barcode` VARCHAR(80) NOT NULL,
          `name` VARCHAR(180) NOT NULL,
          `size` VARCHAR(20) NOT NULL,
          `color` VARCHAR(80) NOT NULL,
          `price` DECIMAL(10, 2) NOT NULL,
          `qty` INT NOT NULL,
          `subtotal` DECIMAL(10, 2) NOT NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `suppliers` (
          `id` VARCHAR(64) NOT NULL PRIMARY KEY,
          `company` VARCHAR(160) NOT NULL,
          `contact` VARCHAR(120) NOT NULL,
          `phone` VARCHAR(60) NOT NULL,
          `category` VARCHAR(140) NOT NULL,
          `notes` TEXT NULL,
          `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    ");

    $count = (int) $pdo->query("SELECT COUNT(*) FROM products")->fetchColumn();
    if ($count === 0) {
        $seedProducts = [
            ['prod-1', '7501001001011', 'Chaqueta Utility Oversize', 68.50, 'M, L', json_encode(['M' => 8, 'L' => 6]), 14, 'Verde Oliva', 'Masculino', makeGarmentSvg('#E6F5F4', '#0F2F2F', '#2EF2E2', 'UTILITY')],
            ['prod-2', '7501001001028', 'Blazer Sastre Minimal', 84.00, 'S, M', json_encode(['S' => 5, 'M' => 4]), 9, 'Beige Arena', 'Femenino', makeGarmentSvg('#F4FAFA', '#C8B89E', '#0F2F2F', 'BLAZER')],
            ['prod-3', '7501001001035', 'Camisa Lino Relaxed', 42.00, 'L', json_encode(['L' => 4]), 4, 'Blanco Hueso', 'Masculino', makeGarmentSvg('#E6F5F4', '#FFFFFF', '#0F2F2F', 'LINO L')],
            ['prod-4', '7501001001042', 'Vestido Midi Ribbed', 56.00, 'S, M', json_encode(['S' => 5, 'M' => 6]), 11, 'Negro Carbón', 'Femenino', makeGarmentSvg('#E6F5F4', '#1E2D2D', '#2EF2E2', 'MIDI')],
            ['prod-5', '7501001001059', 'Sudadera Heavyweight Essential', 49.50, 'XL', json_encode(['XL' => 3]), 3, 'Terracota', 'Masculino', makeGarmentSvg('#F4FAFA', '#D96B38', '#0F2F2F', 'HOODIE XL')],
        ];
        $stmt = $pdo->prepare("INSERT INTO products (id, barcode, name, price, size, sizes, stock, color, gender, image) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
        foreach ($seedProducts as $p) {
            $stmt->execute($p);
        }

        $supCount = (int) $pdo->query("SELECT COUNT(*) FROM suppliers")->fetchColumn();
        if ($supCount === 0) {
            $supStmt = $pdo->prepare("INSERT INTO suppliers (id, company, contact, phone, category, notes) VALUES (?, ?, ?, ?, ?, ?)");
            $supStmt->execute(['sup-1', 'Textiles del Norte S.A.', 'Mariana Gómez', '+58 412 555 0192', 'Chaquetas y Sastrería', 'Entregas los martes. Pedido mínimo 12 piezas.']);
            $supStmt->execute(['sup-2', 'Atelier Urbano Studio', 'Carlos Mendoza', '+58 414 555 0834', 'Básicos, Lino y Punto', 'Reposición rápida en 48h.']);
        }
    }
}

function normalizeProductRow(array $p): array
{
    $p['price'] = (float) $p['price'];
    $p['stock'] = (int) $p['stock'];
    $decoded = !empty($p['sizes']) ? json_decode((string) $p['sizes'], true) : null;
    if (is_array($decoded) && count($decoded) > 0) {
        $cleanSizes = [];
        foreach ($decoded as $sz => $qty) {
            $cleanSizes[(string) $sz] = max(0, (int) $qty);
        }
        $p['sizes'] = $cleanSizes;
    } else {
        $fallbackSize = trim((string) ($p['size'] ?: 'U'));
        $p['sizes'] = [$fallbackSize => $p['stock']];
    }
    return $p;
}

try {
    $pdo = getDB();
    ensureSchemaAndSeed($pdo);

    $action = $_GET['action'] ?? '';

    if ($action === 'bootstrap') {
        $products = $pdo->query("SELECT id, barcode, name, price, size, sizes, stock, color, gender, description, image, created_at AS createdAt FROM products ORDER BY created_at DESC")->fetchAll();
        foreach ($products as &$p) {
            $p = normalizeProductRow($p);
        }

        $salesRows = $pdo->query("SELECT id, client_id, client_cedula, client_first_name, client_last_name, total, created_at FROM sales ORDER BY created_at DESC")->fetchAll();
        $itemsRows = $pdo->query("SELECT sale_id, product_id, barcode, name, size, color, price, qty, subtotal FROM sale_items ORDER BY id ASC")->fetchAll();

        $itemsBySale = [];
        foreach ($itemsRows as $it) {
            $itemsBySale[$it['sale_id']][] = [
                'productId' => $it['product_id'],
                'barcode' => $it['barcode'],
                'name' => $it['name'],
                'size' => $it['size'],
                'color' => $it['color'],
                'price' => (float) $it['price'],
                'qty' => (int) $it['qty'],
                'subtotal' => (float) $it['subtotal'],
            ];
        }

        $sales = [];
        $purchasesByClient = [];
        foreach ($salesRows as $s) {
            $saleItems = $itemsBySale[$s['id']] ?? [];
            $saleObj = [
                'id' => $s['id'],
                'date' => date('c', strtotime($s['created_at'])),
                'client' => [
                    'cedula' => $s['client_cedula'],
                    'firstName' => $s['client_first_name'],
                    'lastName' => $s['client_last_name'],
                ],
                'items' => $saleItems,
                'total' => (float) $s['total'],
            ];
            $sales[] = $saleObj;

            $purchasesByClient[$s['client_id']][] = [
                'saleId' => $s['id'],
                'date' => date('c', strtotime($s['created_at'])),
                'total' => (float) $s['total'],
                'items' => $saleItems,
            ];
        }

        $clientsRows = $pdo->query("SELECT id, cedula, first_name, last_name, created_at FROM clients ORDER BY created_at DESC")->fetchAll();
        $clients = [];
        foreach ($clientsRows as $c) {
            $clients[] = [
                'id' => $c['id'],
                'cedula' => $c['cedula'],
                'firstName' => $c['first_name'],
                'lastName' => $c['last_name'],
                'createdAt' => date('c', strtotime($c['created_at'])),
                'purchases' => $purchasesByClient[$c['id']] ?? [],
            ];
        }

        $suppliers = $pdo->query("SELECT id, company, contact, phone, category, notes FROM suppliers ORDER BY created_at DESC")->fetchAll();

        jsonResponse([
            'ok' => true,
            'products' => $products,
            'clients' => $clients,
            'sales' => $sales,
            'suppliers' => $suppliers,
        ]);
    }

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        jsonResponse(['ok' => false, 'error' => 'Método no permitido'], 405);
    }

    $body = getJsonBody();

    if ($action === 'add_product') {
        $barcode = trim((string) ($body['barcode'] ?? ''));
        $name = trim((string) ($body['name'] ?? ''));
        $price = (float) ($body['price'] ?? 0);
        $rawSizes = $body['sizes'] ?? null;
        $color = trim((string) ($body['color'] ?? ''));
        $gender = ($body['gender'] ?? 'Masculino') === 'Femenino' ? 'Femenino' : 'Masculino';
        $description = trim((string) ($body['description'] ?? ''));
        $image = (string) ($body['image'] ?? '');

        $sizesMap = [];
        if (is_array($rawSizes) && count($rawSizes) > 0) {
            foreach ($rawSizes as $sz => $qty) {
                $cleanSz = trim((string) $sz);
                if ($cleanSz !== '') {
                    $sizesMap[$cleanSz] = max(0, (int) $qty);
                }
            }
        } else {
            $fallbackSize = trim((string) ($body['size'] ?? 'S'));
            $sizesMap[$fallbackSize] = max(0, (int) ($body['stock'] ?? 0));
        }

        if ($barcode === '' || $name === '' || $color === '' || count($sizesMap) === 0) {
            jsonResponse(['ok' => false, 'error' => 'Completa todos los campos requeridos y al menos una talla.'], 400);
        }

        $stock = array_sum($sizesMap);
        $sizeLabel = implode(', ', array_keys($sizesMap));
        $sizesJson = json_encode($sizesMap, JSON_UNESCAPED_UNICODE);

        $dup = $pdo->prepare("SELECT id FROM products WHERE barcode = ?");
        $dup->execute([$barcode]);
        if ($dup->fetch()) {
            jsonResponse(['ok' => false, 'error' => 'Ya existe una prenda con ese código de barras.'], 409);
        }

        if ($image === '') {
            $image = makeGarmentSvg('#E6F5F4', '#0F2F2F', '#2EF2E2', $sizeLabel ?: 'PRENDA');
        }

        $id = 'prod-' . time() . '-' . bin2hex(random_bytes(2));
        $stmt = $pdo->prepare("INSERT INTO products (id, barcode, name, price, size, sizes, stock, color, gender, description, image) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
        $stmt->execute([$id, $barcode, $name, $price, $sizeLabel, $sizesJson, $stock, $color, $gender, $description, $image]);

        jsonResponse([
            'ok' => true,
            'product' => [
                'id' => $id,
                'barcode' => $barcode,
                'name' => $name,
                'price' => $price,
                'size' => $sizeLabel,
                'sizes' => $sizesMap,
                'stock' => $stock,
                'color' => $color,
                'gender' => $gender,
                'description' => $description,
                'image' => $image,
                'createdAt' => date('c'),
            ],
        ]);
    }

    if ($action === 'add_stock') {
        $productId = trim((string) ($body['productId'] ?? ''));
        $sizeKey = trim((string) ($body['size'] ?? ''));
        $qty = (int) ($body['qty'] ?? 0);

        if ($productId === '' || $qty <= 0) {
            jsonResponse(['ok' => false, 'error' => 'Cantidad o producto inválido.'], 400);
        }

        $fetch = $pdo->prepare("SELECT id, barcode, name, price, size, sizes, stock, color, gender, image FROM products WHERE id = ?");
        $fetch->execute([$productId]);
        $prod = $fetch->fetch();
        if (!$prod) {
            jsonResponse(['ok' => false, 'error' => 'Producto no encontrado.'], 404);
        }

        $prod = normalizeProductRow($prod);
        $sizesMap = $prod['sizes'];
        if ($sizeKey === '') {
            $sizeKey = (string) array_key_first($sizesMap);
        }
        $sizesMap[$sizeKey] = ($sizesMap[$sizeKey] ?? 0) + $qty;
        $newStock = array_sum($sizesMap);
        $newSizeLabel = implode(', ', array_keys($sizesMap));

        $stmt = $pdo->prepare("UPDATE products SET size = ?, sizes = ?, stock = ? WHERE id = ?");
        $stmt->execute([$newSizeLabel, json_encode($sizesMap, JSON_UNESCAPED_UNICODE), $newStock, $productId]);

        $prod['size'] = $newSizeLabel;
        $prod['sizes'] = $sizesMap;
        $prod['stock'] = $newStock;

        jsonResponse(['ok' => true, 'product' => $prod]);
    }

    if ($action === 'complete_sale') {
        $cedula = trim((string) ($body['cedula'] ?? ''));
        $firstName = trim((string) ($body['firstName'] ?? ''));
        $lastName = trim((string) ($body['lastName'] ?? ''));
        $cartItems = $body['cartItems'] ?? [];

        if ($cedula === '' || $firstName === '' || $lastName === '') {
            jsonResponse(['ok' => false, 'error' => 'Completa la cédula, nombre y apellido del cliente.'], 400);
        }
        if (!is_array($cartItems) || count($cartItems) === 0) {
            jsonResponse(['ok' => false, 'error' => 'El carrito está vacío.'], 400);
        }

        $pdo->beginTransaction();
        try {
            $total = 0.0;
            $verifiedItems = [];

            $lockStmt = $pdo->prepare("SELECT id, barcode, name, size, sizes, color, price, stock FROM products WHERE id = ? FOR UPDATE");
            $deductStmt = $pdo->prepare("UPDATE products SET sizes = ?, stock = ? WHERE id = ?");

            foreach ($cartItems as $item) {
                $pid = (string) ($item['productId'] ?? '');
                $chosenSize = trim((string) ($item['size'] ?? ''));
                $qty = (int) ($item['qty'] ?? 0);
                if ($pid === '' || $qty <= 0) {
                    throw new RuntimeException('Ítem inválido en el carrito.');
                }

                $lockStmt->execute([$pid]);
                $prod = $lockStmt->fetch();
                if (!$prod) {
                    throw new RuntimeException('Uno de los productos ya no existe en el inventario.');
                }
                $prod = normalizeProductRow($prod);
                $sizesMap = $prod['sizes'];
                if ($chosenSize === '') {
                    $chosenSize = (string) array_key_first($sizesMap);
                }
                $availableForSize = $sizesMap[$chosenSize] ?? 0;

                if ($availableForSize < $qty) {
                    throw new RuntimeException('Stock insuficiente para "' . $prod['name'] . '" talla ' . $chosenSize . '. Disponible: ' . $availableForSize . '.');
                }

                $sizesMap[$chosenSize] = $availableForSize - $qty;
                $newTotalStock = array_sum($sizesMap);
                $deductStmt->execute([json_encode($sizesMap, JSON_UNESCAPED_UNICODE), $newTotalStock, $pid]);

                $price = (float) $prod['price'];
                $subtotal = $price * $qty;
                $total += $subtotal;

                $verifiedItems[] = [
                    'productId' => $prod['id'],
                    'barcode' => $prod['barcode'],
                    'name' => $prod['name'],
                    'size' => $chosenSize,
                    'color' => $prod['color'],
                    'price' => $price,
                    'qty' => $qty,
                    'subtotal' => $subtotal,
                ];
            }

            // Upsert client by cedula
            $findClient = $pdo->prepare("SELECT id FROM clients WHERE LOWER(cedula) = LOWER(?) LIMIT 1");
            $findClient->execute([$cedula]);
            $existingClient = $findClient->fetch();

            if ($existingClient) {
                $clientId = $existingClient['id'];
                $updClient = $pdo->prepare("UPDATE clients SET first_name = ?, last_name = ? WHERE id = ?");
                $updClient->execute([$firstName, $lastName, $clientId]);
            } else {
                $clientId = 'cli-' . time() . '-' . bin2hex(random_bytes(2));
                $insClient = $pdo->prepare("INSERT INTO clients (id, cedula, first_name, last_name) VALUES (?, ?, ?, ?)");
                $insClient->execute([$clientId, $cedula, $firstName, $lastName]);
            }

            $saleId = 'V-' . substr((string) round(microtime(true) * 1000), -6);
            $insSale = $pdo->prepare("INSERT INTO sales (id, client_id, client_cedula, client_first_name, client_last_name, total) VALUES (?, ?, ?, ?, ?, ?)");
            $insSale->execute([$saleId, $clientId, $cedula, $firstName, $lastName, $total]);

            $insItem = $pdo->prepare("INSERT INTO sale_items (sale_id, product_id, barcode, name, size, color, price, qty, subtotal) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
            foreach ($verifiedItems as $vi) {
                $insItem->execute([
                    $saleId,
                    $vi['productId'],
                    $vi['barcode'],
                    $vi['name'],
                    $vi['size'],
                    $vi['color'],
                    $vi['price'],
                    $vi['qty'],
                    $vi['subtotal'],
                ]);
            }

            $pdo->commit();

            jsonResponse([
                'ok' => true,
                'sale' => [
                    'id' => $saleId,
                    'date' => date('c'),
                    'client' => [
                        'cedula' => $cedula,
                        'firstName' => $firstName,
                        'lastName' => $lastName,
                    ],
                    'items' => $verifiedItems,
                    'total' => $total,
                ],
            ]);
        } catch (Throwable $txErr) {
            $pdo->rollBack();
            jsonResponse(['ok' => false, 'error' => $txErr->getMessage()], 400);
        }
    }

    if ($action === 'upsert_supplier') {
        $id = trim((string) ($body['id'] ?? ''));
        $company = trim((string) ($body['company'] ?? ''));
        $contact = trim((string) ($body['contact'] ?? ''));
        $phone = trim((string) ($body['phone'] ?? ''));
        $category = trim((string) ($body['category'] ?? ''));
        $notes = trim((string) ($body['notes'] ?? ''));

        if ($company === '' || $contact === '' || $phone === '' || $category === '') {
            jsonResponse(['ok' => false, 'error' => 'Completa los campos obligatorios del proveedor.'], 400);
        }

        if ($id !== '') {
            $stmt = $pdo->prepare("UPDATE suppliers SET company = ?, contact = ?, phone = ?, category = ?, notes = ? WHERE id = ?");
            $stmt->execute([$company, $contact, $phone, $category, $notes, $id]);
        } else {
            $id = 'sup-' . time() . '-' . bin2hex(random_bytes(2));
            $stmt = $pdo->prepare("INSERT INTO suppliers (id, company, contact, phone, category, notes) VALUES (?, ?, ?, ?, ?, ?)");
            $stmt->execute([$id, $company, $contact, $phone, $category, $notes]);
        }

        jsonResponse([
            'ok' => true,
            'supplier' => [
                'id' => $id,
                'company' => $company,
                'contact' => $contact,
                'phone' => $phone,
                'category' => $category,
                'notes' => $notes,
            ],
        ]);
    }

    jsonResponse(['ok' => false, 'error' => 'Acción no reconocida.'], 404);
} catch (Throwable $e) {
    jsonResponse(['ok' => false, 'error' => 'Error de servidor/BD: ' . $e->getMessage()], 500);
}
