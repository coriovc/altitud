-- ==========================================================================
-- ALTITUD POS & INVENTORY — MySQL / MariaDB Schema (Spaceship & Laragon)
-- ==========================================================================

CREATE DATABASE IF NOT EXISTS `altitud_db`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `altitud_db`;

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
  `description` TEXT NULL,
  `image` MEDIUMTEXT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_products_name` (`name`),
  INDEX `idx_products_gender` (`gender`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `clients` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `cedula` VARCHAR(40) NOT NULL UNIQUE,
  `first_name` VARCHAR(100) NOT NULL,
  `last_name` VARCHAR(100) NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sales` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `client_id` VARCHAR(64) NOT NULL,
  `client_cedula` VARCHAR(40) NOT NULL,
  `client_first_name` VARCHAR(100) NOT NULL,
  `client_last_name` VARCHAR(100) NOT NULL,
  `total` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_sales_created_at` (`created_at`),
  CONSTRAINT `fk_sales_client` FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
  `subtotal` DECIMAL(10, 2) NOT NULL,
  CONSTRAINT `fk_sale_items_sale` FOREIGN KEY (`sale_id`) REFERENCES `sales`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `suppliers` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY,
  `company` VARCHAR(160) NOT NULL,
  `contact` VARCHAR(120) NOT NULL,
  `phone` VARCHAR(60) NOT NULL,
  `category` VARCHAR(140) NOT NULL,
  `notes` TEXT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
