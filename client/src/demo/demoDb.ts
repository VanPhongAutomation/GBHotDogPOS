import { BankSetting, InvoiceItem, InvoiceStatus, RecipeItem, UserRole } from '../types';

export const DEMO_DB_KEY = 'gb_hotdog_demo_db_v1';

export interface DemoUserRecord {
  id: number;
  username: string;
  full_name: string;
  password: string;
  role: UserRole;
  booth_id: number | null;
  phone: string | null;
  is_active: boolean;
  must_change_password: boolean;
  created_at: string;
}

export interface DemoBoothRecord {
  id: number;
  name: string;
  address: string;
  status: 'active' | 'closed';
  phone: string | null;
  is_deleted: boolean;
  created_at: string;
}

export interface DemoMenuRecord {
  id: number;
  name: string;
  description: string | null;
  price: number;
  image_url: string | null;
  category: string;
  is_available: boolean;
  is_deleted: boolean;
  recipes: RecipeItem[];
}

export interface DemoIngredientRecord {
  id: number;
  name: string;
  unit: string;
  min_stock_central: number;
  min_stock_booth: number;
  is_active: boolean;
}

export interface DemoStockTxRecord {
  id: number;
  ingredient_id: number;
  booth_id: number | null;
  transaction_type: string;
  direction: 'in' | 'out';
  quantity: number;
  unit_cost: number | null;
  balance_after: number;
  performed_by: number;
  related_invoice_id: number | null;
  note: string | null;
  transacted_at: string;
}

export interface DemoShiftRecord {
  id: number;
  booth_id: number;
  shift_date: string;
  shift_name: string;
  start_time: string;
  end_time: string;
  status: 'scheduled' | 'open' | 'closed';
  notes: string | null;
  staff_ids: number[];
}

export interface DemoInvoiceRecord {
  id: number;
  invoice_code: string;
  booth_id: number;
  shift_id: number | null;
  staff_id: number;
  total_amount: number;
  status: InvoiceStatus;
  payment_method: 'cash' | 'transfer';
  note: string | null;
  cancel_reason: string | null;
  status_updated_by: number | null;
  status_updated_at: string | null;
  created_at: string;
  items: InvoiceItem[];
}

export interface DemoNotificationRecord {
  id: number;
  recipient_user_id: number;
  type: string;
  title: string;
  message: string;
  invoice_id: number | null;
  booth_id: number | null;
  actor_user_id: number | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface DemoCameraRecord {
  id: number;
  booth_id: number;
  name: string;
  stream_path: string;
  rtsp_url: string | null;
  mediamtx_host: string | null;
  webrtc_port: number;
  hls_port: number;
  playback_mode: 'whep' | 'iframe' | 'hls';
  is_active: boolean;
  notes: string | null;
  created_at: string;
}

export interface DemoDatabase {
  seq: {
    user: number;
    booth: number;
    menu: number;
    ingredient: number;
    tx: number;
    shift: number;
    invoice: number;
    bank: number;
    notification: number;
    camera: number;
  };
  users: DemoUserRecord[];
  booths: DemoBoothRecord[];
  menu: DemoMenuRecord[];
  ingredients: DemoIngredientRecord[];
  stocks: Record<string, number>; // `${ingredient_id}_${location_key}`
  stockTransactions: DemoStockTxRecord[];
  shifts: DemoShiftRecord[];
  invoices: DemoInvoiceRecord[];
  bankSettings: BankSetting[];
  notifications: DemoNotificationRecord[];
  cameras: DemoCameraRecord[];
}

function pad2(n: number) {
  return String(n).padStart(2, '0');
}

function fmtDate(d: Date) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function fmtDateTime(d: Date) {
  return `${fmtDate(d)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

export function createInitialDemoDb(): DemoDatabase {
  const now = new Date();
  const yesterday = new Date(now.getTime() - 86400000);
  const twoDaysAgo = new Date(now.getTime() - 2 * 86400000);
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, Math.min(now.getDate(), 25));

  const todayStr = fmtDate(now);
  const yesterdayStr = fmtDate(yesterday);
  const twoDaysStr = fmtDate(twoDaysAgo);
  const lastMonthStr = fmtDate(lastMonth);

  const booths: DemoBoothRecord[] = [
    {
      id: 1,
      name: 'Quầy 1 - Nguyễn Huệ',
      address: '123 Nguyễn Huệ, Quận 1, TP.HCM',
      status: 'active',
      phone: '0901 234 567',
      is_deleted: false,
      created_at: `${lastMonthStr} 08:00:00`,
    },
    {
      id: 2,
      name: 'Quầy 2 - Lê Văn Sỹ',
      address: '456 Lê Văn Sỹ, Quận 3, TP.HCM',
      status: 'active',
      phone: '0909 876 543',
      is_deleted: false,
      created_at: `${lastMonthStr} 08:00:00`,
    },
  ];

  const users: DemoUserRecord[] = [
    {
      id: 1,
      username: 'admin',
      full_name: 'Admin GB HotDog (Demo)',
      password: 'admin123',
      role: 'admin',
      booth_id: null,
      phone: '0900 000 001',
      is_active: true,
      must_change_password: false,
      created_at: `${lastMonthStr} 08:00:00`,
    },
    {
      id: 2,
      username: 'quanly1',
      full_name: 'Nguyễn Minh Quân',
      password: '123456',
      role: 'manager',
      booth_id: 1,
      phone: '0901 111 222',
      is_active: true,
      must_change_password: false,
      created_at: `${lastMonthStr} 08:00:00`,
    },
    {
      id: 3,
      username: 'nhanvien1',
      full_name: 'Trần Thị Lan',
      password: '123456',
      role: 'staff',
      booth_id: 1,
      phone: '0901 333 444',
      is_active: true,
      must_change_password: false,
      created_at: `${lastMonthStr} 08:00:00`,
    },
    {
      id: 4,
      username: 'quanly2',
      full_name: 'Lê Hoàng Nam',
      password: '123456',
      role: 'manager',
      booth_id: 2,
      phone: '0902 555 666',
      is_active: true,
      must_change_password: false,
      created_at: `${lastMonthStr} 08:00:00`,
    },
    {
      id: 5,
      username: 'nhanvien2',
      full_name: 'Phạm Quốc Bảo',
      password: '123456',
      role: 'staff',
      booth_id: 2,
      phone: '0902 777 888',
      is_active: true,
      must_change_password: false,
      created_at: `${lastMonthStr} 08:00:00`,
    },
  ];

  const ingDefs = [
    { id: 1, name: 'Sausage', unit: 'cái', central: 500, booth: 120, minC: 100, minB: 30 },
    { id: 2, name: 'Yellow mustard', unit: 'ml', central: 6000, booth: 1500, minC: 1000, minB: 300 },
    { id: 3, name: 'Ketchup', unit: 'ml', central: 6000, booth: 1500, minC: 1000, minB: 300 },
    { id: 4, name: 'Pickle relish', unit: 'g', central: 4000, booth: 1000, minC: 800, minB: 200 },
    { id: 5, name: 'Hành tây', unit: 'g', central: 5000, booth: 1200, minC: 1000, minB: 300 },
    { id: 6, name: 'Sauerkraut', unit: 'g', central: 4000, booth: 900, minC: 800, minB: 200 },
    { id: 7, name: 'Pickle spear', unit: 'cái', central: 300, booth: 80, minC: 60, minB: 20 },
    { id: 8, name: 'Sweet relish', unit: 'g', central: 4000, booth: 900, minC: 800, minB: 200 },
    { id: 9, name: 'Tomato', unit: 'g', central: 5000, booth: 1200, minC: 1000, minB: 300 },
    { id: 10, name: 'Mustard', unit: 'ml', central: 4000, booth: 1000, minC: 800, minB: 200 },
    { id: 11, name: 'Chili beef sauce', unit: 'g', central: 8000, booth: 2000, minC: 1500, minB: 400 },
    { id: 12, name: 'Cheddar cheese', unit: 'g', central: 6000, booth: 1500, minC: 1000, minB: 300 },
    { id: 13, name: 'Pickle chips', unit: 'g', central: 3500, booth: 900, minC: 600, minB: 200 },
    { id: 14, name: 'Bacon', unit: 'lát', central: 400, booth: 100, minC: 80, minB: 25 },
    { id: 15, name: 'Onion relish', unit: 'g', central: 4000, booth: 1000, minC: 800, minB: 200 },
    { id: 16, name: 'bun', unit: 'cái', central: 500, booth: 120, minC: 100, minB: 30 },
  ];

  const ingredients: DemoIngredientRecord[] = ingDefs.map((x) => ({
    id: x.id,
    name: x.name,
    unit: x.unit,
    min_stock_central: x.minC,
    min_stock_booth: x.minB,
    is_active: true,
  }));

  const stocks: Record<string, number> = {};
  const stockTransactions: DemoStockTxRecord[] = [];
  let txId = 1;

  for (const ing of ingDefs) {
    stocks[`${ing.id}_central`] = ing.central;
    stockTransactions.push({
      id: txId++,
      ingredient_id: ing.id,
      booth_id: null,
      transaction_type: 'import_central',
      direction: 'in',
      quantity: ing.central,
      unit_cost: null,
      balance_after: ing.central,
      performed_by: 1,
      related_invoice_id: null,
      note: 'Nhập kho tổng ban đầu (Demo)',
      transacted_at: `${twoDaysStr} 07:30:00`,
    });

    for (const [bId, perf] of [
      [1, 2],
      [2, 4],
    ]) {
      stocks[`${ing.id}_booth_${bId}`] = ing.booth;
      stockTransactions.push({
        id: txId++,
        ingredient_id: ing.id,
        booth_id: bId,
        transaction_type: 'import_booth',
        direction: 'in',
        quantity: ing.booth,
        unit_cost: null,
        balance_after: ing.booth,
        performed_by: perf,
        related_invoice_id: null,
        note: 'Nhập hàng đầu kỳ tại quầy',
        transacted_at: `${yesterdayStr} 07:00:00`,
      });
    }
  }

  const menu: DemoMenuRecord[] = [
    {
      id: 1,
      name: 'Classic American Hotdog',
      description: 'Xúc xích nướng thơm lừng, mù tạt vàng, tương cà và dưa chuột muối relish truyền thống.',
      price: 35000,
      image_url: '/uploads/menu/classic-american-hotdog.jpg',
      category: 'Hotdog',
      is_available: true,
      is_deleted: false,
      recipes: [
        { ingredient_id: 16, quantity_required: 1 },
        { ingredient_id: 1, quantity_required: 1 },
        { ingredient_id: 2, quantity_required: 15 },
        { ingredient_id: 3, quantity_required: 15 },
        { ingredient_id: 4, quantity_required: 15 },
      ],
    },
    {
      id: 2,
      name: 'New York Hotdog',
      description: 'Phong cách đường phố New York với bắp cải muối Sauerkraut, hành tây xào và mù tạt đậm vị.',
      price: 35000,
      image_url: '/uploads/menu/new-york-hotdog.jpg',
      category: 'Hotdog',
      is_available: true,
      is_deleted: false,
      recipes: [
        { ingredient_id: 16, quantity_required: 1 },
        { ingredient_id: 1, quantity_required: 1 },
        { ingredient_id: 6, quantity_required: 30 },
        { ingredient_id: 5, quantity_required: 20 },
        { ingredient_id: 10, quantity_required: 15 },
      ],
    },
    {
      id: 3,
      name: 'Chicago Style Hotdog',
      description: 'Đậm sắc màu với dưa chuột muối nguyên thanh, cà chua tươi, sweet relish, hành tây và mù tạt vàng.',
      price: 35000,
      image_url: '/uploads/menu/chicago-style-hotdog.jpg',
      category: 'Hotdog',
      is_available: true,
      is_deleted: false,
      recipes: [
        { ingredient_id: 16, quantity_required: 1 },
        { ingredient_id: 1, quantity_required: 1 },
        { ingredient_id: 2, quantity_required: 15 },
        { ingredient_id: 8, quantity_required: 15 },
        { ingredient_id: 5, quantity_required: 15 },
        { ingredient_id: 9, quantity_required: 30 },
        { ingredient_id: 7, quantity_required: 1 },
      ],
    },
    {
      id: 4,
      name: 'Chili Cheese Hotdog',
      description: 'Phủ đẫm sốt bò hầm cay Chili Beef đậm đà cùng phô mai Cheddar tan chảy béo ngậy.',
      price: 35000,
      image_url: '/uploads/menu/chili-cheese-hotdog.jpg',
      category: 'Hotdog',
      is_available: true,
      is_deleted: false,
      recipes: [
        { ingredient_id: 16, quantity_required: 1 },
        { ingredient_id: 1, quantity_required: 1 },
        { ingredient_id: 11, quantity_required: 50 },
        { ingredient_id: 12, quantity_required: 30 },
        { ingredient_id: 5, quantity_required: 15 },
      ],
    },
    {
      id: 5,
      name: 'Bacon Cheese Hotdog',
      description: 'Xúc xích kết hợp thịt xông khói giòn rụm, phô mai Cheddar, pickle chips và sốt hành tây.',
      price: 35000,
      image_url: '/uploads/menu/bacon-cheese-hotdog.jpg',
      category: 'Hotdog',
      is_available: true,
      is_deleted: false,
      recipes: [
        { ingredient_id: 16, quantity_required: 1 },
        { ingredient_id: 1, quantity_required: 1 },
        { ingredient_id: 14, quantity_required: 2 },
        { ingredient_id: 12, quantity_required: 30 },
        { ingredient_id: 13, quantity_required: 15 },
        { ingredient_id: 15, quantity_required: 20 },
      ],
    },
  ];

  const shifts: DemoShiftRecord[] = [
    {
      id: 1,
      booth_id: 1,
      shift_date: todayStr,
      shift_name: 'Ca sáng',
      start_time: '07:00:00',
      end_time: '14:00:00',
      status: 'open',
      notes: null,
      staff_ids: [2, 3],
    },
    {
      id: 2,
      booth_id: 1,
      shift_date: todayStr,
      shift_name: 'Ca chiều',
      start_time: '14:00:00',
      end_time: '21:30:00',
      status: 'scheduled',
      notes: null,
      staff_ids: [3],
    },
    {
      id: 3,
      booth_id: 2,
      shift_date: todayStr,
      shift_name: 'Ca sáng',
      start_time: '07:00:00',
      end_time: '14:00:00',
      status: 'open',
      notes: null,
      staff_ids: [4, 5],
    },
    {
      id: 4,
      booth_id: 1,
      shift_date: yesterdayStr,
      shift_name: 'Ca sáng',
      start_time: '07:00:00',
      end_time: '14:00:00',
      status: 'closed',
      notes: null,
      staff_ids: [3],
    },
    {
      id: 5,
      booth_id: 2,
      shift_date: yesterdayStr,
      shift_name: 'Ca chiều',
      start_time: '14:00:00',
      end_time: '21:30:00',
      status: 'closed',
      notes: null,
      staff_ids: [5],
    },
  ];

  const compactToday = todayStr.replace(/-/g, '');
  const compactYest = yesterdayStr.replace(/-/g, '');
  const compactLastM = lastMonthStr.replace(/-/g, '');

  const invoices: DemoInvoiceRecord[] = [
    {
      id: 1,
      invoice_code: `HD-${compactToday}-0001`,
      booth_id: 1,
      shift_id: 1,
      staff_id: 3,
      total_amount: 105000,
      status: 'paid',
      payment_method: 'cash',
      note: null,
      cancel_reason: null,
      status_updated_by: null,
      status_updated_at: null,
      created_at: `${todayStr} 08:15:00`,
      items: [
        { menu_item_id: 1, item_name: 'Classic American Hotdog', unit_price: 35000, quantity: 2, subtotal: 70000 },
        { menu_item_id: 4, item_name: 'Chili Cheese Hotdog', unit_price: 35000, quantity: 1, subtotal: 35000 },
      ],
    },
    {
      id: 2,
      invoice_code: `HD-${compactToday}-0002`,
      booth_id: 1,
      shift_id: 1,
      staff_id: 2,
      total_amount: 105000,
      status: 'paid',
      payment_method: 'transfer',
      note: null,
      cancel_reason: null,
      status_updated_by: null,
      status_updated_at: null,
      created_at: `${todayStr} 09:30:00`,
      items: [
        { menu_item_id: 5, item_name: 'Bacon Cheese Hotdog', unit_price: 35000, quantity: 2, subtotal: 70000 },
        { menu_item_id: 2, item_name: 'New York Hotdog', unit_price: 35000, quantity: 1, subtotal: 35000 },
      ],
    },
    {
      id: 3,
      invoice_code: `HD-${compactToday}-0003`,
      booth_id: 2,
      shift_id: 3,
      staff_id: 5,
      total_amount: 140000,
      status: 'paid',
      payment_method: 'cash',
      note: null,
      cancel_reason: null,
      status_updated_by: null,
      status_updated_at: null,
      created_at: `${todayStr} 10:10:00`,
      items: [
        { menu_item_id: 3, item_name: 'Chicago Style Hotdog', unit_price: 35000, quantity: 2, subtotal: 70000 },
        { menu_item_id: 1, item_name: 'Classic American Hotdog', unit_price: 35000, quantity: 2, subtotal: 70000 },
      ],
    },
    {
      id: 4,
      invoice_code: `HD-${compactToday}-0004`,
      booth_id: 2,
      shift_id: 3,
      staff_id: 5,
      total_amount: 70000,
      status: 'unpaid',
      payment_method: 'transfer',
      note: 'Chờ khách quét mã QR',
      cancel_reason: null,
      status_updated_by: null,
      status_updated_at: null,
      created_at: `${todayStr} 10:45:00`,
      items: [
        { menu_item_id: 4, item_name: 'Chili Cheese Hotdog', unit_price: 35000, quantity: 2, subtotal: 70000 },
      ],
    },
    {
      id: 5,
      invoice_code: `HD-${compactYest}-0001`,
      booth_id: 1,
      shift_id: 4,
      staff_id: 3,
      total_amount: 245000,
      status: 'paid',
      payment_method: 'cash',
      note: null,
      cancel_reason: null,
      status_updated_by: null,
      status_updated_at: null,
      created_at: `${yesterdayStr} 11:20:00`,
      items: [
        { menu_item_id: 1, item_name: 'Classic American Hotdog', unit_price: 35000, quantity: 3, subtotal: 105000 },
        { menu_item_id: 3, item_name: 'Chicago Style Hotdog', unit_price: 35000, quantity: 2, subtotal: 70000 },
        { menu_item_id: 5, item_name: 'Bacon Cheese Hotdog', unit_price: 35000, quantity: 2, subtotal: 70000 },
      ],
    },
    {
      id: 6,
      invoice_code: `HD-${compactYest}-0002`,
      booth_id: 2,
      shift_id: 5,
      staff_id: 5,
      total_amount: 210000,
      status: 'paid',
      payment_method: 'transfer',
      note: null,
      cancel_reason: null,
      status_updated_by: null,
      status_updated_at: null,
      created_at: `${yesterdayStr} 16:45:00`,
      items: [
        { menu_item_id: 2, item_name: 'New York Hotdog', unit_price: 35000, quantity: 3, subtotal: 105000 },
        { menu_item_id: 4, item_name: 'Chili Cheese Hotdog', unit_price: 35000, quantity: 3, subtotal: 105000 },
      ],
    },
    {
      id: 7,
      invoice_code: `HD-${compactLastM}-0001`,
      booth_id: 1,
      shift_id: null,
      staff_id: 2,
      total_amount: 350000,
      status: 'paid',
      payment_method: 'transfer',
      note: 'Đơn nhóm tháng trước',
      cancel_reason: null,
      status_updated_by: null,
      status_updated_at: null,
      created_at: `${lastMonthStr} 12:00:00`,
      items: [
        { menu_item_id: 1, item_name: 'Classic American Hotdog', unit_price: 35000, quantity: 5, subtotal: 175000 },
        { menu_item_id: 5, item_name: 'Bacon Cheese Hotdog', unit_price: 35000, quantity: 5, subtotal: 175000 },
      ],
    },
  ];

  // Demo-only sample bank setting so VietQR works immediately when trying Demo mode
  const bankSettings: BankSetting[] = [
    {
      id: 1,
      booth_id: null,
      booth_name: null,
      scope_key: 'default',
      bank_bin: '970422',
      bank_short_name: 'MB Bank',
      account_number: '0123456789',
      account_name: 'GB HOTDOG DEMO',
      transfer_prefix: 'GBHD',
      is_enabled: true,
      updated_by_name: 'Admin GB HotDog (Demo)',
      updated_at: `${todayStr} 08:00:00`,
    },
  ];

  const cameras: DemoCameraRecord[] = [
    {
      id: 1,
      booth_id: 1,
      name: 'Cam 1 — Quầy thu ngân & Bếp nóng',
      stream_path: 'quay1-cam1',
      rtsp_url: 'rtsp://admin:demo123@192.168.1.51:554/stream2',
      mediamtx_host: null,
      webrtc_port: 8889,
      hls_port: 8888,
      playback_mode: 'whep',
      is_active: true,
      notes: 'Lưu trữ thẻ nhớ microSD 128GB tại camera',
      created_at: `${todayStr} 08:00:00`,
    },
    {
      id: 2,
      booth_id: 2,
      name: 'Cam 2 — Khu bán hàng & Khách chờ',
      stream_path: 'quay2-cam1',
      rtsp_url: 'rtsp://admin:demo123@192.168.2.52:554/stream2',
      mediamtx_host: null,
      webrtc_port: 8889,
      hls_port: 8888,
      playback_mode: 'whep',
      is_active: true,
      notes: 'Lưu trữ thẻ nhớ microSD 128GB tại camera',
      created_at: `${todayStr} 08:00:00`,
    },
  ];

  return {
    seq: {
      user: 6,
      booth: 3,
      menu: 6,
      ingredient: 17,
      tx: txId,
      shift: 6,
      invoice: 8,
      bank: 2,
      notification: 1,
      camera: 3,
    },
    users,
    booths,
    menu,
    ingredients,
    stocks,
    stockTransactions,
    shifts,
    invoices,
    bankSettings,
    notifications: [],
    cameras,
  };
}

export function loadDemoDb(): DemoDatabase {
  try {
    const raw = localStorage.getItem(DEMO_DB_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.menu)) {
        if (!Array.isArray(parsed.notifications)) parsed.notifications = [];
        if (!parsed.seq.notification) parsed.seq.notification = 1;
        if (!Array.isArray(parsed.cameras)) {
          const fresh = createInitialDemoDb();
          parsed.cameras = fresh.cameras;
          parsed.seq.camera = fresh.seq.camera;
        }
        return parsed as DemoDatabase;
      }
    }
  } catch {
    // ignore corrupt storage
  }
  const fresh = createInitialDemoDb();
  saveDemoDb(fresh);
  return fresh;
}

export function saveDemoDb(db: DemoDatabase) {
  localStorage.setItem(DEMO_DB_KEY, JSON.stringify(db));
}

export function resetDemoDb(): DemoDatabase {
  const fresh = createInitialDemoDb();
  saveDemoDb(fresh);
  return fresh;
}
