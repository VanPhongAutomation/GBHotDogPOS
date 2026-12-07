const bcrypt = require('bcryptjs');
const { pool } = require('./pool');
const { initDatabase } = require('./init');

function pad2(n) {
  return String(n).padStart(2, '0');
}

function formatDate(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function formatDateTime(d) {
  return `${formatDate(d)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

async function seedDatabase() {
  await initDatabase();

  const conn = await pool.getConnection();
  try {
    const [[{ userCount }]] = await conn.query('SELECT COUNT(*) AS userCount FROM users');
    if (userCount > 0) {
      console.log('[DB] Database already seeded. Skipping.');
      return;
    }

    await conn.beginTransaction();

    // 1. Booths
    const [booth1Res] = await conn.query(
      `INSERT INTO booths (name, address, status, phone) VALUES (?, ?, ?, ?)`,
      ['Quầy 1 - Nguyễn Huệ', '123 Nguyễn Huệ, Quận 1, TP.HCM', 'active', '0901 234 567']
    );
    const booth1Id = booth1Res.insertId;

    const [booth2Res] = await conn.query(
      `INSERT INTO booths (name, address, status, phone) VALUES (?, ?, ?, ?)`,
      ['Quầy 2 - Lê Văn Sỹ', '456 Lê Văn Sỹ, Quận 3, TP.HCM', 'active', '0909 876 543']
    );
    const booth2Id = booth2Res.insertId;

    // 2. Users (Admin, Managers, Staff)
    const adminHash = await bcrypt.hash('admin123', 10);
    const defaultHash = await bcrypt.hash('123456', 10);

    const [adminRes] = await conn.query(
      `INSERT INTO users (username, full_name, password_hash, role, booth_id, phone) VALUES (?, ?, ?, 'admin', NULL, ?)`,
      ['admin', 'Admin GB HotDog', adminHash, '0900 000 001']
    );
    const adminId = adminRes.insertId;

    const [mgr1Res] = await conn.query(
      `INSERT INTO users (username, full_name, password_hash, role, booth_id, phone) VALUES (?, ?, ?, 'manager', ?, ?)`,
      ['quanly1', 'Nguyễn Minh Quân', defaultHash, booth1Id, '0901 111 222']
    );
    const mgr1Id = mgr1Res.insertId;

    const [staff1Res] = await conn.query(
      `INSERT INTO users (username, full_name, password_hash, role, booth_id, phone) VALUES (?, ?, ?, 'staff', ?, ?)`,
      ['nhanvien1', 'Trần Thị Lan', defaultHash, booth1Id, '0901 333 444']
    );
    const staff1Id = staff1Res.insertId;

    const [mgr2Res] = await conn.query(
      `INSERT INTO users (username, full_name, password_hash, role, booth_id, phone) VALUES (?, ?, ?, 'manager', ?, ?)`,
      ['quanly2', 'Lê Hoàng Nam', defaultHash, booth2Id, '0902 555 666']
    );
    const mgr2Id = mgr2Res.insertId;

    const [staff2Res] = await conn.query(
      `INSERT INTO users (username, full_name, password_hash, role, booth_id, phone) VALUES (?, ?, ?, 'staff', ?, ?)`,
      ['nhanvien2', 'Phạm Quốc Bảo', defaultHash, booth2Id, '0902 777 888']
    );
    const staff2Id = staff2Res.insertId;

    // 3. Menu Items (5 hotdogs at 35,000 VND)
    const menuSeed = [
      {
        name: 'Classic American Hotdog',
        description: 'Xúc xích nướng thơm lừng, mù tạt vàng, tương cà và dưa chuột muối relish truyền thống.',
        price: 35000,
        image_url: '/uploads/menu/classic-american-hotdog.jpg',
        recipe: [
          ['bun', 1],
          ['Sausage', 1],
          ['Yellow mustard', 15],
          ['Ketchup', 15],
          ['Pickle relish', 15],
        ],
      },
      {
        name: 'New York Hotdog',
        description: 'Phong cách đường phố New York với bắp cải muối Sauerkraut, hành tây xào và mù tạt đậm vị.',
        price: 35000,
        image_url: '/uploads/menu/new-york-hotdog.jpg',
        recipe: [
          ['bun', 1],
          ['Sausage', 1],
          ['Sauerkraut', 30],
          ['Hành tây', 20],
          ['Mustard', 15],
        ],
      },
      {
        name: 'Chicago Style Hotdog',
        description: 'Đậm sắc màu với dưa chuột muối nguyên thanh, cà chua tươi, sweet relish, hành tây và mù tạt vàng.',
        price: 35000,
        image_url: '/uploads/menu/chicago-style-hotdog.jpg',
        recipe: [
          ['bun', 1],
          ['Sausage', 1],
          ['Yellow mustard', 15],
          ['Sweet relish', 15],
          ['Hành tây', 15],
          ['Tomato', 30],
          ['Pickle spear', 1],
        ],
      },
      {
        name: 'Chili Cheese Hotdog',
        description: 'Phủ đẫm sốt bò hầm cay Chili Beef đậm đà cùng phô mai Cheddar tan chảy béo ngậy.',
        price: 35000,
        image_url: '/uploads/menu/chili-cheese-hotdog.jpg',
        recipe: [
          ['bun', 1],
          ['Sausage', 1],
          ['Chili beef sauce', 50],
          ['Cheddar cheese', 30],
          ['Hành tây', 15],
        ],
      },
      {
        name: 'Bacon Cheese Hotdog',
        description: 'Xúc xích kết hợp thịt xông khói giòn rụm, phô mai Cheddar, pickle chips và sốt hành tây.',
        price: 35000,
        image_url: '/uploads/menu/bacon-cheese-hotdog.jpg',
        recipe: [
          ['bun', 1],
          ['Sausage', 1],
          ['Bacon', 2],
          ['Cheddar cheese', 30],
          ['Pickle chips', 15],
          ['Onion relish', 20],
        ],
      },
    ];

    const menuIds = [];
    for (const item of menuSeed) {
      const [mRes] = await conn.query(
        `INSERT INTO menu_items (name, description, price, image_url, category) VALUES (?, ?, ?, ?, 'Hotdog')`,
        [item.name, item.description, item.price, item.image_url]
      );
      menuIds.push({ id: mRes.insertId, ...item });
    }

    // 4. 16 Ingredients (exact list from specification)
    const ingredientSeed = [
      { name: 'Sausage', unit: 'cái', central: 500, booth: 120, minC: 100, minB: 30 },
      { name: 'Yellow mustard', unit: 'ml', central: 6000, booth: 1500, minC: 1000, minB: 300 },
      { name: 'Ketchup', unit: 'ml', central: 6000, booth: 1500, minC: 1000, minB: 300 },
      { name: 'Pickle relish', unit: 'g', central: 4000, booth: 1000, minC: 800, minB: 200 },
      { name: 'Hành tây', unit: 'g', central: 5000, booth: 1200, minC: 1000, minB: 300 },
      { name: 'Sauerkraut', unit: 'g', central: 4000, booth: 900, minC: 800, minB: 200 },
      { name: 'Pickle spear', unit: 'cái', central: 300, booth: 80, minC: 60, minB: 20 },
      { name: 'Sweet relish', unit: 'g', central: 4000, booth: 900, minC: 800, minB: 200 },
      { name: 'Tomato', unit: 'g', central: 5000, booth: 1200, minC: 1000, minB: 300 },
      { name: 'Mustard', unit: 'ml', central: 4000, booth: 1000, minC: 800, minB: 200 },
      { name: 'Chili beef sauce', unit: 'g', central: 8000, booth: 2000, minC: 1500, minB: 400 },
      { name: 'Cheddar cheese', unit: 'g', central: 6000, booth: 1500, minC: 1000, minB: 300 },
      { name: 'Pickle chips', unit: 'g', central: 3500, booth: 900, minC: 600, minB: 200 },
      { name: 'Bacon', unit: 'lát', central: 400, booth: 100, minC: 80, minB: 25 },
      { name: 'Onion relish', unit: 'g', central: 4000, booth: 1000, minC: 800, minB: 200 },
      { name: 'bun', unit: 'cái', central: 500, booth: 120, minC: 100, minB: 30 },
    ];

    const ingMap = new Map();
    const now = new Date();
    const twoDaysAgo = new Date(now.getTime() - 2 * 86400000);
    const yesterday = new Date(now.getTime() - 1 * 86400000);

    for (const ing of ingredientSeed) {
      const [iRes] = await conn.query(
        `INSERT INTO ingredients (name, unit, min_stock_central, min_stock_booth) VALUES (?, ?, ?, ?)`,
        [ing.name, ing.unit, ing.minC, ing.minB]
      );
      const ingId = iRes.insertId;
      ingMap.set(ing.name, ingId);

      // Central warehouse initial import
      await conn.query(
        `INSERT INTO inventory_stocks (ingredient_id, booth_id, location_key, quantity) VALUES (?, NULL, 'central', ?)`,
        [ingId, ing.central]
      );
      await conn.query(
        `INSERT INTO stock_transactions
          (ingredient_id, booth_id, transaction_type, direction, quantity, balance_after, performed_by, note, transacted_at)
         VALUES (?, NULL, 'import_central', 'in', ?, ?, ?, 'Nhập kho tổng ban đầu', ?)`,
        [ingId, ing.central, ing.central, adminId, formatDateTime(twoDaysAgo)]
      );

      // Booth 1 & Booth 2 initial stock
      for (const [bId, performerId] of [
        [booth1Id, mgr1Id],
        [booth2Id, mgr2Id],
      ]) {
        await conn.query(
          `INSERT INTO inventory_stocks (ingredient_id, booth_id, location_key, quantity) VALUES (?, ?, ?, ?)`,
          [ingId, bId, `booth_${bId}`, ing.booth]
        );
        await conn.query(
          `INSERT INTO stock_transactions
            (ingredient_id, booth_id, transaction_type, direction, quantity, balance_after, performed_by, note, transacted_at)
           VALUES (?, ?, 'import_booth', 'in', ?, ?, ?, 'Nhập hàng đầu kỳ cho quầy', ?)`,
          [ingId, bId, ing.booth, ing.booth, performerId, formatDateTime(yesterday)]
        );
      }
    }

    // 5. Link recipes
    for (const m of menuIds) {
      for (const [ingName, qty] of m.recipe) {
        const ingId = ingMap.get(ingName);
        if (ingId) {
          await conn.query(
            `INSERT INTO menu_item_recipes (menu_item_id, ingredient_id, quantity_required) VALUES (?, ?, ?)`,
            [m.id, ingId, qty]
          );
        }
      }
    }

    // 6. Create shifts (today & yesterday) + assignments
    const todayStr = formatDate(now);
    const yesterdayStr = formatDate(yesterday);

    const [s1TodayMorning] = await conn.query(
      `INSERT INTO shifts (booth_id, shift_date, shift_name, start_time, end_time, status, created_by)
       VALUES (?, ?, 'Ca sáng', '07:00:00', '14:00:00', 'open', ?)`,
      [booth1Id, todayStr, mgr1Id]
    );
    const [s1TodayAfternoon] = await conn.query(
      `INSERT INTO shifts (booth_id, shift_date, shift_name, start_time, end_time, status, created_by)
       VALUES (?, ?, 'Ca chiều', '14:00:00', '21:30:00', 'scheduled', ?)`,
      [booth1Id, todayStr, mgr1Id]
    );
    const [s2TodayMorning] = await conn.query(
      `INSERT INTO shifts (booth_id, shift_date, shift_name, start_time, end_time, status, created_by)
       VALUES (?, ?, 'Ca sáng', '07:00:00', '14:00:00', 'open', ?)`,
      [booth2Id, todayStr, mgr2Id]
    );
    const [s1Yesterday] = await conn.query(
      `INSERT INTO shifts (booth_id, shift_date, shift_name, start_time, end_time, status, created_by)
       VALUES (?, ?, 'Ca sáng', '07:00:00', '14:00:00', 'closed', ?)`,
      [booth1Id, yesterdayStr, mgr1Id]
    );
    const [s2Yesterday] = await conn.query(
      `INSERT INTO shifts (booth_id, shift_date, shift_name, start_time, end_time, status, created_by)
       VALUES (?, ?, 'Ca chiều', '14:00:00', '21:30:00', 'closed', ?)`,
      [booth2Id, yesterdayStr, mgr2Id]
    );

    const assignments = [
      [s1TodayMorning.insertId, staff1Id, mgr1Id],
      [s1TodayMorning.insertId, mgr1Id, mgr1Id],
      [s1TodayAfternoon.insertId, staff1Id, mgr1Id],
      [s2TodayMorning.insertId, staff2Id, mgr2Id],
      [s2TodayMorning.insertId, mgr2Id, mgr2Id],
      [s1Yesterday.insertId, staff1Id, mgr1Id],
      [s2Yesterday.insertId, staff2Id, mgr2Id],
    ];
    for (const [shId, uId, byId] of assignments) {
      await conn.query(
        `INSERT INTO shift_assignments (shift_id, user_id, assigned_by) VALUES (?, ?, ?)`,
        [shId, uId, byId]
      );
    }

    // 7. Sample invoices (today & recent days so charts & booth revenue show live data)
    const sampleInvoices = [
      {
        code: `HD-${todayStr.replace(/-/g, '')}-0001`,
        boothId: booth1Id,
        shiftId: s1TodayMorning.insertId,
        staffId: staff1Id,
        status: 'paid',
        payment: 'cash',
        createdAt: `${todayStr} 08:15:00`,
        items: [
          { menu: menuIds[0], qty: 2 },
          { menu: menuIds[3], qty: 1 },
        ],
      },
      {
        code: `HD-${todayStr.replace(/-/g, '')}-0002`,
        boothId: booth1Id,
        shiftId: s1TodayMorning.insertId,
        staffId: mgr1Id,
        status: 'paid',
        payment: 'transfer',
        createdAt: `${todayStr} 08:30:00`,
        items: [
          { menu: menuIds[4], qty: 2 },
          { menu: menuIds[1], qty: 1 },
        ],
      },
      {
        code: `HD-${todayStr.replace(/-/g, '')}-0003`,
        boothId: booth2Id,
        shiftId: s2TodayMorning.insertId,
        staffId: staff2Id,
        status: 'paid',
        payment: 'cash',
        createdAt: `${todayStr} 08:40:00`,
        items: [
          { menu: menuIds[2], qty: 2 },
          { menu: menuIds[0], qty: 2 },
        ],
      },
      {
        code: `HD-${todayStr.replace(/-/g, '')}-0004`,
        boothId: booth2Id,
        shiftId: s2TodayMorning.insertId,
        staffId: staff2Id,
        status: 'unpaid',
        payment: 'cash',
        createdAt: `${todayStr} 08:45:00`,
        items: [{ menu: menuIds[3], qty: 1 }],
      },
      {
        code: `HD-${yesterdayStr.replace(/-/g, '')}-0001`,
        boothId: booth1Id,
        shiftId: s1Yesterday.insertId,
        staffId: staff1Id,
        status: 'paid',
        payment: 'cash',
        createdAt: `${yesterdayStr} 10:20:00`,
        items: [
          { menu: menuIds[0], qty: 3 },
          { menu: menuIds[2], qty: 2 },
          { menu: menuIds[4], qty: 2 },
        ],
      },
      {
        code: `HD-${yesterdayStr.replace(/-/g, '')}-0002`,
        boothId: booth2Id,
        shiftId: s2Yesterday.insertId,
        staffId: staff2Id,
        status: 'paid',
        payment: 'transfer',
        createdAt: `${yesterdayStr} 16:45:00`,
        items: [
          { menu: menuIds[1], qty: 3 },
          { menu: menuIds[3], qty: 3 },
        ],
      },
    ];

    for (const inv of sampleInvoices) {
      const total = inv.items.reduce((sum, it) => sum + it.menu.price * it.qty, 0);
      const [invRes] = await conn.query(
        `INSERT INTO invoices (invoice_code, booth_id, shift_id, staff_id, total_amount, status, payment_method, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [inv.code, inv.boothId, inv.shiftId, inv.staffId, total, inv.status, inv.payment, inv.createdAt]
      );
      for (const it of inv.items) {
        await conn.query(
          `INSERT INTO invoice_items (invoice_id, menu_item_id, item_name, unit_price, quantity, subtotal)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [invRes.insertId, it.menu.id, it.menu.name, it.menu.price, it.qty, it.menu.price * it.qty]
        );
      }
    }

    await conn.commit();
    console.log('[DB] Seed completed successfully!');
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

if (require.main === module) {
  seedDatabase()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[DB] Seed failed:', err);
      process.exit(1);
    });
}

module.exports = { seedDatabase };
