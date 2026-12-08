const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });
const mysql = require('mysql2/promise');

async function initDatabase() {
  const host = process.env.DB_HOST || '127.0.0.1';
  const port = Number(process.env.DB_PORT || 3306);
  const user = process.env.DB_USER || 'root';
  const password = process.env.DB_PASSWORD || '';
  const dbName = process.env.DB_NAME || 'gb_hotdog';

  const conn = await mysql.createConnection({
    host,
    port,
    user,
    password,
    multipleStatements: true,
    ...(process.env.DB_SSL === 'true' ? { ssl: { rejectUnauthorized: false } } : {}),
  });

  try {
    await conn.query(
      `CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
    );
    await conn.query(`USE \`${dbName}\`;`);

    const schemaSql = `
      CREATE TABLE IF NOT EXISTS booths (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(150) NOT NULL,
        address VARCHAR(255) NOT NULL,
        status ENUM('active', 'closed') NOT NULL DEFAULT 'active',
        phone VARCHAR(30) NULL,
        is_deleted TINYINT(1) NOT NULL DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

      CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        username VARCHAR(80) NOT NULL UNIQUE,
        full_name VARCHAR(150) NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        role ENUM('admin', 'manager', 'staff') NOT NULL DEFAULT 'staff',
        booth_id INT NULL,
        phone VARCHAR(30) NULL,
        is_active TINYINT(1) NOT NULL DEFAULT 1,
        must_change_password TINYINT(1) NOT NULL DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT fk_users_booth FOREIGN KEY (booth_id) REFERENCES booths(id) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

      CREATE TABLE IF NOT EXISTS shifts (
        id INT AUTO_INCREMENT PRIMARY KEY,
        booth_id INT NOT NULL,
        shift_date DATE NOT NULL,
        shift_name VARCHAR(80) NOT NULL,
        start_time TIME NOT NULL DEFAULT '08:00:00',
        end_time TIME NOT NULL DEFAULT '14:00:00',
        status ENUM('scheduled', 'open', 'closed') NOT NULL DEFAULT 'scheduled',
        created_by INT NULL,
        notes VARCHAR(255) NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_shifts_booth FOREIGN KEY (booth_id) REFERENCES booths(id),
        CONSTRAINT fk_shifts_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
        INDEX idx_shifts_booth_date (booth_id, shift_date)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

      CREATE TABLE IF NOT EXISTS shift_assignments (
        id INT AUTO_INCREMENT PRIMARY KEY,
        shift_id INT NOT NULL,
        user_id INT NOT NULL,
        assigned_by INT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_shift_user (shift_id, user_id),
        CONSTRAINT fk_sa_shift FOREIGN KEY (shift_id) REFERENCES shifts(id) ON DELETE CASCADE,
        CONSTRAINT fk_sa_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        CONSTRAINT fk_sa_assigner FOREIGN KEY (assigned_by) REFERENCES users(id) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

      CREATE TABLE IF NOT EXISTS menu_items (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(150) NOT NULL,
        description TEXT NULL,
        price DECIMAL(12, 0) NOT NULL DEFAULT 35000,
        image_url MEDIUMTEXT NULL,
        category VARCHAR(80) NOT NULL DEFAULT 'Hotdog',
        is_available TINYINT(1) NOT NULL DEFAULT 1,
        is_deleted TINYINT(1) NOT NULL DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

      CREATE TABLE IF NOT EXISTS ingredients (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(150) NOT NULL UNIQUE,
        unit VARCHAR(40) NOT NULL DEFAULT 'cái',
        min_stock_central DECIMAL(12, 2) NOT NULL DEFAULT 50,
        min_stock_booth DECIMAL(12, 2) NOT NULL DEFAULT 15,
        is_active TINYINT(1) NOT NULL DEFAULT 1,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

      CREATE TABLE IF NOT EXISTS menu_item_recipes (
        id INT AUTO_INCREMENT PRIMARY KEY,
        menu_item_id INT NOT NULL,
        ingredient_id INT NOT NULL,
        quantity_required DECIMAL(10, 2) NOT NULL DEFAULT 1,
        UNIQUE KEY uq_recipe (menu_item_id, ingredient_id),
        CONSTRAINT fk_recipe_menu FOREIGN KEY (menu_item_id) REFERENCES menu_items(id) ON DELETE CASCADE,
        CONSTRAINT fk_recipe_ing FOREIGN KEY (ingredient_id) REFERENCES ingredients(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

      CREATE TABLE IF NOT EXISTS inventory_stocks (
        id INT AUTO_INCREMENT PRIMARY KEY,
        ingredient_id INT NOT NULL,
        booth_id INT NULL,
        location_key VARCHAR(40) NOT NULL,
        quantity DECIMAL(12, 2) NOT NULL DEFAULT 0,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_ing_loc (ingredient_id, location_key),
        CONSTRAINT fk_stock_ing FOREIGN KEY (ingredient_id) REFERENCES ingredients(id),
        CONSTRAINT fk_stock_booth FOREIGN KEY (booth_id) REFERENCES booths(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

      CREATE TABLE IF NOT EXISTS stock_transactions (
        id INT AUTO_INCREMENT PRIMARY KEY,
        ingredient_id INT NOT NULL,
        booth_id INT NULL,
        transaction_type ENUM(
          'import_central',
          'export_central',
          'import_booth',
          'export_booth',
          'transfer_out_central',
          'transfer_in_booth',
          'sale_deduct',
          'cancel_restore'
        ) NOT NULL,
        direction ENUM('in', 'out') NOT NULL,
        quantity DECIMAL(12, 2) NOT NULL,
        unit_cost DECIMAL(12, 2) NULL,
        balance_after DECIMAL(12, 2) NOT NULL DEFAULT 0,
        performed_by INT NOT NULL,
        related_invoice_id INT NULL,
        note VARCHAR(255) NULL,
        transacted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_st_ing FOREIGN KEY (ingredient_id) REFERENCES ingredients(id),
        CONSTRAINT fk_st_booth FOREIGN KEY (booth_id) REFERENCES booths(id) ON DELETE SET NULL,
        CONSTRAINT fk_st_user FOREIGN KEY (performed_by) REFERENCES users(id),
        INDEX idx_st_date (transacted_at),
        INDEX idx_st_booth (booth_id, transacted_at),
        INDEX idx_st_ing (ingredient_id, transacted_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

      CREATE TABLE IF NOT EXISTS invoices (
        id INT AUTO_INCREMENT PRIMARY KEY,
        invoice_code VARCHAR(40) NOT NULL UNIQUE,
        booth_id INT NOT NULL,
        shift_id INT NULL,
        staff_id INT NOT NULL,
        total_amount DECIMAL(12, 0) NOT NULL DEFAULT 0,
        status ENUM('unpaid', 'paid', 'cancelled') NOT NULL DEFAULT 'unpaid',
        payment_method ENUM('cash', 'transfer') NOT NULL DEFAULT 'cash',
        note VARCHAR(255) NULL,
        cancel_reason VARCHAR(255) NULL,
        status_updated_by INT NULL,
        status_updated_at DATETIME NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_inv_booth FOREIGN KEY (booth_id) REFERENCES booths(id),
        CONSTRAINT fk_inv_shift FOREIGN KEY (shift_id) REFERENCES shifts(id) ON DELETE SET NULL,
        CONSTRAINT fk_inv_staff FOREIGN KEY (staff_id) REFERENCES users(id),
        CONSTRAINT fk_inv_updater FOREIGN KEY (status_updated_by) REFERENCES users(id) ON DELETE SET NULL,
        INDEX idx_inv_date (created_at),
        INDEX idx_inv_booth (booth_id, created_at),
        INDEX idx_inv_staff (staff_id, created_at),
        INDEX idx_inv_shift (shift_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

      CREATE TABLE IF NOT EXISTS invoice_items (
        id INT AUTO_INCREMENT PRIMARY KEY,
        invoice_id INT NOT NULL,
        menu_item_id INT NULL,
        item_name VARCHAR(150) NOT NULL,
        unit_price DECIMAL(12, 0) NOT NULL,
        quantity INT NOT NULL,
        subtotal DECIMAL(12, 0) NOT NULL,
        CONSTRAINT fk_ii_invoice FOREIGN KEY (invoice_id) REFERENCES invoices(id),
        CONSTRAINT fk_ii_menu FOREIGN KEY (menu_item_id) REFERENCES menu_items(id) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

      CREATE TABLE IF NOT EXISTS bank_settings (
        id INT AUTO_INCREMENT PRIMARY KEY,
        booth_id INT NULL,
        scope_key VARCHAR(40) NOT NULL UNIQUE,
        bank_bin VARCHAR(16) NOT NULL,
        bank_short_name VARCHAR(80) NOT NULL,
        account_number VARCHAR(60) NOT NULL,
        account_name VARCHAR(150) NOT NULL,
        transfer_prefix VARCHAR(40) NOT NULL DEFAULT 'GBHD',
        is_enabled TINYINT(1) NOT NULL DEFAULT 1,
        updated_by INT NULL,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT fk_bs_booth FOREIGN KEY (booth_id) REFERENCES booths(id) ON DELETE CASCADE,
        CONSTRAINT fk_bs_user FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

      CREATE TABLE IF NOT EXISTS notifications (
        id INT AUTO_INCREMENT PRIMARY KEY,
        recipient_user_id INT NOT NULL,
        type VARCHAR(40) NOT NULL DEFAULT 'invoice_cancelled',
        title VARCHAR(200) NOT NULL,
        message TEXT NOT NULL,
        invoice_id INT NULL,
        booth_id INT NULL,
        actor_user_id INT NULL,
        is_read TINYINT(1) NOT NULL DEFAULT 0,
        read_at DATETIME NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_notif_recipient FOREIGN KEY (recipient_user_id) REFERENCES users(id) ON DELETE CASCADE,
        CONSTRAINT fk_notif_invoice FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE SET NULL,
        CONSTRAINT fk_notif_booth FOREIGN KEY (booth_id) REFERENCES booths(id) ON DELETE SET NULL,
        CONSTRAINT fk_notif_actor FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL,
        INDEX idx_notif_recipient (recipient_user_id, is_read, created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

      CREATE TABLE IF NOT EXISTS cameras (
        id INT AUTO_INCREMENT PRIMARY KEY,
        booth_id INT NOT NULL,
        name VARCHAR(120) NOT NULL,
        stream_path VARCHAR(120) NOT NULL UNIQUE,
        rtsp_url VARCHAR(500) NULL,
        mediamtx_host VARCHAR(255) NULL,
        webrtc_port INT NOT NULL DEFAULT 8889,
        hls_port INT NOT NULL DEFAULT 8888,
        playback_mode ENUM('whep', 'iframe', 'hls') NOT NULL DEFAULT 'whep',
        is_active TINYINT(1) NOT NULL DEFAULT 1,
        notes VARCHAR(255) NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT fk_cam_booth FOREIGN KEY (booth_id) REFERENCES booths(id) ON DELETE CASCADE,
        INDEX idx_cam_booth (booth_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `;

    await conn.query(schemaSql);
    console.log(`[DB] Database "${dbName}" and all tables initialized successfully.`);
  } finally {
    await conn.end();
  }
}

if (require.main === module) {
  initDatabase()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[DB] Init failed:', err);
      process.exit(1);
    });
}

module.exports = { initDatabase };
