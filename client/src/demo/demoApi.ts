import { BankSetting, InvoiceStatus, User } from '../types';
import {
  DemoDatabase,
  DemoInvoiceRecord,
  DemoUserRecord,
  fmtDateTime,
  loadDemoDb,
  saveDemoDb,
} from './demoDb';
import { generateBrowserVietQr, sanitizeAscii, VIETNAM_BANKS } from './vietqrBrowser';

function todayStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function toPublicUser(db: DemoDatabase, u: DemoUserRecord): User {
  const b = u.booth_id ? db.booths.find((x) => x.id === u.booth_id && !x.is_deleted) : null;
  return {
    id: u.id,
    username: u.username,
    full_name: u.full_name,
    role: u.role,
    booth_id: u.booth_id,
    booth_name: b?.name || null,
    booth_address: b?.address || null,
    booth_status: b?.status || null,
    phone: u.phone,
    is_active: u.is_active,
    must_change_password: u.must_change_password,
    created_at: u.created_at,
  };
}

function getAuthUser(db: DemoDatabase, token: string | null): DemoUserRecord {
  if (!token || !token.startsWith('demo_user_')) {
    throw new Error('Chưa đăng nhập phiên Demo. Vui lòng đăng nhập lại.');
  }
  const uid = Number(token.replace('demo_user_', ''));
  const u = db.users.find((x) => x.id === uid && x.is_active);
  if (!u) {
    throw new Error('Tài khoản Demo không tồn tại hoặc đã bị khoá.');
  }
  return u;
}

function requireRole(u: DemoUserRecord, ...roles: string[]) {
  if (!roles.includes(u.role)) {
    throw new Error('Bạn không có quyền thực hiện thao tác này.');
  }
}

function adjustDemoStock(db: DemoDatabase, ingId: number, boothId: number | null, delta: number): number {
  const loc = boothId ? `booth_${boothId}` : 'central';
  const key = `${ingId}_${loc}`;
  const next = Number(((db.stocks[key] || 0) + delta).toFixed(2));
  db.stocks[key] = next;
  return next;
}

function applyInvoiceStockEffect(
  db: DemoDatabase,
  inv: DemoInvoiceRecord,
  userId: number,
  mode: 'deduct' | 'restore'
) {
  const totals = new Map<number, number>();
  for (const it of inv.items) {
    const m = db.menu.find((x) => x.id === it.menu_item_id);
    if (!m) continue;
    for (const r of m.recipes) {
      totals.set(r.ingredient_id, (totals.get(r.ingredient_id) || 0) + r.quantity_required * it.quantity);
    }
  }
  const nowStr = fmtDateTime(new Date());
  for (const [ingId, qty] of totals.entries()) {
    const delta = mode === 'deduct' ? -qty : qty;
    const bal = adjustDemoStock(db, ingId, inv.booth_id, delta);
    db.stockTransactions.unshift({
      id: db.seq.tx++,
      ingredient_id: ingId,
      booth_id: inv.booth_id,
      transaction_type: mode === 'deduct' ? 'sale_deduct' : 'cancel_restore',
      direction: mode === 'deduct' ? 'out' : 'in',
      quantity: qty,
      unit_cost: null,
      balance_after: bal,
      performed_by: userId,
      related_invoice_id: inv.id,
      note:
        mode === 'deduct'
          ? `Trừ nguyên liệu theo hoá đơn #${inv.id}`
          : `Hoàn nguyên liệu do huỷ hoá đơn #${inv.id}`,
      transacted_at: nowStr,
    });
  }
}

function resolveBankSetting(db: DemoDatabase, boothId: number | null): BankSetting | null {
  if (boothId) {
    const specific = db.bankSettings.find((s) => s.scope_key === `booth_${boothId}` && s.is_enabled);
    if (specific) return specific;
  }
  return db.bankSettings.find((s) => s.scope_key === 'default' && s.is_enabled) || null;
}

function periodKey(dt: string, groupBy: string): string {
  const datePart = String(dt).slice(0, 10);
  if (groupBy === 'year') return datePart.slice(0, 4);
  if (groupBy === 'month') return datePart.slice(0, 7);
  return datePart;
}

async function parseBody(body: BodyInit | null | undefined): Promise<any> {
  if (!body) return {};
  if (body instanceof FormData) {
    const obj: Record<string, any> = {};
    for (const [k, v] of body.entries()) {
      if (v instanceof File) {
        obj[k] = await fileToDataUrl(v);
      } else {
        obj[k] = v;
      }
    }
    return obj;
  }
  if (typeof body === 'string') {
    try {
      return JSON.parse(body);
    } catch {
      return {};
    }
  }
  return {};
}

export async function handleDemoRequest<T = any>(
  url: string,
  options: RequestInit,
  token: string | null
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const parsed = new URL(url, 'http://demo.local');
  const pathname = parsed.pathname;
  const qs = parsed.searchParams;
  const body = await parseBody(options.body);
  const db = loadDemoDb();

  // ---------------- AUTH ----------------
  if (pathname === '/api/auth/login' && method === 'POST') {
    const username = String(body.username || '').trim().toLowerCase();
    const password = String(body.password ?? '');
    const found = db.users.find((u) => u.username.toLowerCase() === username);
    if (!found || found.password !== password) {
      throw new Error('Sai tên đăng nhập hoặc mật khẩu (chế độ Demo).');
    }
    if (!found.is_active) {
      throw new Error('Tài khoản Demo đã bị vô hiệu hoá.');
    }
    return {
      token: `demo_user_${found.id}`,
      user: toPublicUser(db, found),
    } as T;
  }

  const user = getAuthUser(db, token);

  if (pathname === '/api/auth/me' && method === 'GET') {
    return { user: toPublicUser(db, user) } as T;
  }

  if (pathname === '/api/auth/change-password' && method === 'POST') {
    const cur = String(body.currentPassword ?? '');
    const next = String(body.newPassword ?? '');
    if (next.length < 4) throw new Error('Mật khẩu mới phải có ít nhất 4 ký tự.');
    if (user.password !== cur) throw new Error('Mật khẩu hiện tại không đúng.');
    user.password = next;
    user.must_change_password = false;
    saveDemoDb(db);
    return { message: 'Đổi mật khẩu thành công (Demo)!' } as T;
  }

  // ---------------- MENU ----------------
  if (pathname === '/api/menu' && method === 'GET') {
    const items = db.menu
      .filter((m) => !m.is_deleted)
      .map((m) => ({
        ...m,
        recipes: m.recipes.map((r) => {
          const ing = db.ingredients.find((i) => i.id === r.ingredient_id);
          return {
            ingredient_id: r.ingredient_id,
            ingredient_name: ing?.name || '',
            unit: ing?.unit || '',
            quantity_required: r.quantity_required,
          };
        }),
      }));
    return { items } as T;
  }

  if (pathname === '/api/menu' && method === 'POST') {
    requireRole(user, 'admin');
    const name = String(body.name || '').trim();
    if (!name) throw new Error('Vui lòng nhập tên món.');
    const recipes = body.recipes
      ? typeof body.recipes === 'string'
        ? JSON.parse(body.recipes)
        : body.recipes
      : [];
    const newId = db.seq.menu++;
    db.menu.push({
      id: newId,
      name,
      description: body.description ? String(body.description).trim() : null,
      price: Math.round(Number(body.price || 0)),
      image_url: body.image || body.image_url || null,
      category: body.category || 'Hotdog',
      is_available: !(body.is_available === 'false' || body.is_available === false),
      is_deleted: false,
      recipes: Array.isArray(recipes)
        ? recipes.map((r: any) => ({
            ingredient_id: Number(r.ingredient_id),
            quantity_required: Number(r.quantity_required),
          }))
        : [],
    });
    saveDemoDb(db);
    return { id: newId, message: 'Đã thêm món mới vào menu (Demo).' } as T;
  }

  const menuMatch = pathname.match(/^\/api\/menu\/(\d+)$/);
  if (menuMatch && method === 'PUT') {
    requireRole(user, 'admin');
    const id = Number(menuMatch[1]);
    const item = db.menu.find((m) => m.id === id && !m.is_deleted);
    if (!item) throw new Error('Không tìm thấy món.');
    if (body.name !== undefined) item.name = String(body.name).trim();
    if (body.description !== undefined) item.description = String(body.description).trim();
    if (body.price !== undefined) item.price = Math.round(Number(body.price));
    if (body.category !== undefined) item.category = String(body.category);
    if (body.is_available !== undefined) {
      item.is_available = !(body.is_available === 'false' || body.is_available === false || body.is_available === '0');
    }
    if (body.image) item.image_url = body.image;
    else if (body.image_url !== undefined) item.image_url = body.image_url;
    if (body.recipes !== undefined) {
      const parsedRec = typeof body.recipes === 'string' ? JSON.parse(body.recipes) : body.recipes;
      if (Array.isArray(parsedRec)) {
        item.recipes = parsedRec.map((r: any) => ({
          ingredient_id: Number(r.ingredient_id),
          quantity_required: Number(r.quantity_required),
        }));
      }
    }
    saveDemoDb(db);
    return { message: 'Đã cập nhật món (Demo).' } as T;
  }

  if (menuMatch && method === 'DELETE') {
    requireRole(user, 'admin');
    const id = Number(menuMatch[1]);
    const item = db.menu.find((m) => m.id === id && !m.is_deleted);
    if (!item) throw new Error('Không tìm thấy món.');
    item.is_deleted = true;
    item.is_available = false;
    saveDemoDb(db);
    return { message: 'Đã gỡ món khỏi menu (Demo).' } as T;
  }

  // ---------------- BOOTHS ----------------
  if (pathname === '/api/booths' && method === 'GET') {
    const tStr = todayStr();
    const visibleBooths = db.booths.filter(
      (b) => !b.is_deleted && (user.role === 'admin' || !user.booth_id || b.id === user.booth_id)
    );
    const booths = visibleBooths.map((b) => {
      const members = db.users
        .filter((u) => u.booth_id === b.id && u.is_active)
        .sort((a, c) => (a.role === 'manager' ? -1 : c.role === 'manager' ? 1 : a.full_name.localeCompare(c.full_name)))
        .map((u) => ({
          id: u.id,
          username: u.username,
          full_name: u.full_name,
          role: u.role,
          phone: u.phone,
        }));

      const todayInvs = db.invoices.filter((i) => i.booth_id === b.id && i.created_at.startsWith(tStr));
      const paidInvs = todayInvs.filter((i) => i.status === 'paid');
      const unpaidInvs = todayInvs.filter((i) => i.status === 'unpaid');

      return {
        ...b,
        today_revenue: paidInvs.reduce((s, i) => s + i.total_amount, 0),
        today_paid_count: paidInvs.length,
        today_unpaid_count: unpaidInvs.length,
        managers: members.filter((m) => m.role === 'manager'),
        staff: members,
      };
    });
    return { booths } as T;
  }

  if (pathname === '/api/booths' && method === 'POST') {
    requireRole(user, 'admin');
    if (!body.name || !body.address) throw new Error('Vui lòng nhập tên quầy và địa chỉ.');
    const newId = db.seq.booth++;
    db.booths.push({
      id: newId,
      name: String(body.name).trim(),
      address: String(body.address).trim(),
      status: body.status === 'closed' ? 'closed' : 'active',
      phone: body.phone ? String(body.phone).trim() : null,
      is_deleted: false,
      created_at: fmtDateTime(new Date()),
    });
    saveDemoDb(db);
    return { id: newId, message: 'Đã thêm điểm bán mới (Demo).' } as T;
  }

  const boothMatch = pathname.match(/^\/api\/booths\/(\d+)$/);
  if (boothMatch && method === 'PUT') {
    requireRole(user, 'admin');
    const b = db.booths.find((x) => x.id === Number(boothMatch[1]) && !x.is_deleted);
    if (!b) throw new Error('Không tìm thấy điểm bán.');
    if (body.name !== undefined) b.name = String(body.name).trim();
    if (body.address !== undefined) b.address = String(body.address).trim();
    if (body.status === 'active' || body.status === 'closed') b.status = body.status;
    if (body.phone !== undefined) b.phone = body.phone ? String(body.phone).trim() : null;
    saveDemoDb(db);
    return { message: 'Đã cập nhật quầy (Demo).' } as T;
  }

  if (boothMatch && method === 'DELETE') {
    requireRole(user, 'admin');
    const b = db.booths.find((x) => x.id === Number(boothMatch[1]) && !x.is_deleted);
    if (!b) throw new Error('Không tìm thấy điểm bán.');
    b.is_deleted = true;
    b.status = 'closed';
    saveDemoDb(db);
    return { message: 'Đã gỡ điểm bán (Demo).' } as T;
  }

  // ---------------- USERS ----------------
  if (pathname === '/api/users' && method === 'GET') {
    requireRole(user, 'admin', 'manager');
    const list = db.users
      .filter((u) => (user.role === 'manager' ? u.booth_id === user.booth_id : true))
      .map((u) => toPublicUser(db, u));
    return { users: list } as T;
  }

  if (pathname === '/api/users' && method === 'POST') {
    requireRole(user, 'admin');
    const uname = String(body.username || '').trim().toLowerCase();
    const fname = String(body.full_name || '').trim();
    if (!uname || !fname) throw new Error('Vui lòng nhập tên đăng nhập và họ tên.');
    if (db.users.some((u) => u.username.toLowerCase() === uname)) {
      throw new Error('Tên đăng nhập đã tồn tại.');
    }
    const role = ['admin', 'manager', 'staff'].includes(body.role) ? body.role : 'staff';
    const rawPwd = body.password && String(body.password).length > 0 ? String(body.password) : '1';
    const newId = db.seq.user++;
    db.users.push({
      id: newId,
      username: uname,
      full_name: fname,
      password: rawPwd,
      role,
      booth_id: role === 'admin' ? null : body.booth_id ? Number(body.booth_id) : null,
      phone: body.phone ? String(body.phone).trim() : null,
      is_active: true,
      must_change_password: rawPwd === '1',
      created_at: fmtDateTime(new Date()),
    });
    saveDemoDb(db);
    return { id: newId, message: 'Đã tạo tài khoản (Demo).' } as T;
  }

  const userResetMatch = pathname.match(/^\/api\/users\/(\d+)\/reset-password$/);
  if (userResetMatch && method === 'POST') {
    requireRole(user, 'admin');
    const target = db.users.find((u) => u.id === Number(userResetMatch[1]));
    if (!target) throw new Error('Không tìm thấy tài khoản.');
    target.password = '1';
    target.must_change_password = true;
    saveDemoDb(db);
    return {
      message: `Đã reset mật khẩu của ${target.full_name} (${target.username}) về mặc định là "1" (Demo).`,
    } as T;
  }

  const userMatch = pathname.match(/^\/api\/users\/(\d+)$/);
  if (userMatch && method === 'PUT') {
    requireRole(user, 'admin');
    const target = db.users.find((u) => u.id === Number(userMatch[1]));
    if (!target) throw new Error('Không tìm thấy tài khoản.');
    const nextRole = ['admin', 'manager', 'staff'].includes(body.role) ? body.role : target.role;
    if (target.id === user.id && (body.is_active === false || nextRole !== 'admin')) {
      throw new Error('Không thể tự hạ quyền hoặc khoá tài khoản đang đăng nhập.');
    }
    if (body.full_name !== undefined) target.full_name = String(body.full_name).trim();
    target.role = nextRole;
    target.booth_id =
      nextRole === 'admin'
        ? null
        : body.booth_id !== undefined
        ? body.booth_id
          ? Number(body.booth_id)
          : null
        : target.booth_id;
    if (body.phone !== undefined) target.phone = body.phone ? String(body.phone).trim() : null;
    if (body.is_active !== undefined) target.is_active = Boolean(body.is_active);
    saveDemoDb(db);
    return { message: 'Đã cập nhật tài khoản (Demo).' } as T;
  }

  // ---------------- SHIFTS ----------------
  if (pathname === '/api/shifts' && method === 'GET') {
    const bFilter = user.role !== 'admin' ? user.booth_id : qs.get('booth_id') ? Number(qs.get('booth_id')) : null;
    const dateFilter = qs.get('date');
    const list = db.shifts
      .filter((s) => {
        if (bFilter && s.booth_id !== bFilter) return false;
        if (dateFilter && s.shift_date !== dateFilter) return false;
        return true;
      })
      .sort((a, b) => (a.shift_date < b.shift_date ? 1 : a.shift_date > b.shift_date ? -1 : a.start_time.localeCompare(b.start_time)))
      .map((s) => {
        const booth = db.booths.find((b) => b.id === s.booth_id);
        const shInvs = db.invoices.filter((i) => i.shift_id === s.id);
        const paidInvs = shInvs.filter((i) => i.status === 'paid');
        return {
          ...s,
          booth_name: booth?.name || '',
          revenue: paidInvs.reduce((sum, i) => sum + i.total_amount, 0),
          paid_count: paidInvs.length,
          unpaid_count: shInvs.filter((i) => i.status === 'unpaid').length,
          staff: s.staff_ids
            .map((id) => db.users.find((u) => u.id === id))
            .filter(Boolean)
            .map((u) => ({ id: u!.id, username: u!.username, full_name: u!.full_name, role: u!.role })),
        };
      });
    return { shifts: list } as T;
  }

  if (pathname === '/api/shifts' && method === 'POST') {
    requireRole(user, 'admin', 'manager');
    const targetBoothId = user.role === 'manager' ? user.booth_id : Number(body.booth_id);
    if (!targetBoothId) throw new Error('Vui lòng chọn quầy hàng.');
    const newId = db.seq.shift++;
    db.shifts.push({
      id: newId,
      booth_id: targetBoothId,
      shift_date: body.shift_date || todayStr(),
      shift_name: String(body.shift_name || 'Ca sáng').trim(),
      start_time: body.start_time || '07:00:00',
      end_time: body.end_time || '14:00:00',
      status: ['scheduled', 'open', 'closed'].includes(body.status) ? body.status : 'open',
      notes: body.notes ? String(body.notes).trim() : null,
      staff_ids: Array.isArray(body.staff_ids) ? body.staff_ids.map(Number) : [],
    });
    saveDemoDb(db);
    return { id: newId, message: 'Đã tạo ca làm việc (Demo).' } as T;
  }

  const shiftMatch = pathname.match(/^\/api\/shifts\/(\d+)$/);
  if (shiftMatch && method === 'PUT') {
    requireRole(user, 'admin', 'manager');
    const sh = db.shifts.find((s) => s.id === Number(shiftMatch[1]));
    if (!sh) throw new Error('Không tìm thấy ca.');
    if (user.role === 'manager' && sh.booth_id !== user.booth_id) {
      throw new Error('Bạn chỉ có thể chỉnh sửa ca của quầy mình quản lý.');
    }
    if (body.shift_date) sh.shift_date = body.shift_date;
    if (body.shift_name) sh.shift_name = String(body.shift_name).trim();
    if (body.start_time) sh.start_time = body.start_time;
    if (body.end_time) sh.end_time = body.end_time;
    if (['scheduled', 'open', 'closed'].includes(body.status)) sh.status = body.status;
    if (body.notes !== undefined) sh.notes = body.notes ? String(body.notes).trim() : null;
    if (Array.isArray(body.staff_ids)) sh.staff_ids = body.staff_ids.map(Number);
    saveDemoDb(db);
    return { message: 'Đã cập nhật ca làm việc (Demo).' } as T;
  }

  if (shiftMatch && method === 'DELETE') {
    requireRole(user, 'admin', 'manager');
    const id = Number(shiftMatch[1]);
    const sh = db.shifts.find((s) => s.id === id);
    if (!sh) throw new Error('Không tìm thấy ca.');
    if (db.invoices.some((i) => i.shift_id === id)) {
      throw new Error('Ca này đã phát sinh hoá đơn nên không thể xoá. Hãy đóng ca thay vì xoá.');
    }
    db.shifts = db.shifts.filter((s) => s.id !== id);
    saveDemoDb(db);
    return { message: 'Đã xoá ca làm việc (Demo).' } as T;
  }

  // ---------------- INVENTORY ----------------
  if (pathname === '/api/inventory/ingredients' && method === 'GET') {
    return { ingredients: db.ingredients.filter((i) => i.is_active) } as T;
  }

  if (pathname === '/api/inventory/ingredients' && method === 'POST') {
    requireRole(user, 'admin');
    const name = String(body.name || '').trim();
    if (!name) throw new Error('Vui lòng nhập tên nguyên liệu.');
    if (db.ingredients.some((i) => i.name.toLowerCase() === name.toLowerCase())) {
      throw new Error('Nguyên liệu này đã tồn tại.');
    }
    const newId = db.seq.ingredient++;
    db.ingredients.push({
      id: newId,
      name,
      unit: String(body.unit || 'cái').trim(),
      min_stock_central: Number(body.min_stock_central || 50),
      min_stock_booth: Number(body.min_stock_booth || 15),
      is_active: true,
    });
    saveDemoDb(db);
    return { id: newId, message: 'Đã thêm nguyên liệu mới (Demo).' } as T;
  }

  if (pathname === '/api/inventory/summary' && method === 'GET') {
    requireRole(user, 'admin', 'manager');
    const booths = db.booths
      .filter((b) => !b.is_deleted && (user.role === 'admin' || b.id === user.booth_id))
      .map((b) => ({ id: b.id, name: b.name, status: b.status }));

    const items = db.ingredients
      .filter((i) => i.is_active)
      .map((ing) => {
        const centralQty = db.stocks[`${ing.id}_central`] || 0;
        const by_booth: Record<number, number> = {};
        let boothsTotal = 0;
        for (const b of booths) {
          const q = db.stocks[`${ing.id}_booth_${b.id}`] || 0;
          by_booth[b.id] = q;
          boothsTotal += q;
        }
        const totalQty = user.role === 'admin' ? centralQty + boothsTotal : boothsTotal;
        return {
          id: ing.id,
          name: ing.name,
          unit: ing.unit,
          min_stock_central: ing.min_stock_central,
          min_stock_booth: ing.min_stock_booth,
          central_qty: user.role === 'admin' ? centralQty : null,
          by_booth,
          booths_total: boothsTotal,
          total_qty: totalQty,
          is_low_central: user.role === 'admin' && centralQty <= ing.min_stock_central,
          low_booths: booths.filter((b) => (by_booth[b.id] || 0) <= ing.min_stock_booth).map((b) => b.name),
        };
      });

    return { booths, items } as T;
  }

  if (pathname === '/api/inventory/transactions' && method === 'POST') {
    requireRole(user, 'admin', 'manager');
    const { mode, booth_id, items, note, transacted_at } = body;
    if (!Array.isArray(items) || !items.length) throw new Error('Vui lòng chọn ít nhất một nguyên liệu.');
    if (['import_central', 'export_central', 'transfer_to_booth'].includes(mode) && user.role !== 'admin') {
      throw new Error('Chỉ Admin mới có quyền thao tác trên Kho tổng.');
    }
    const targetBoothId =
      user.role === 'manager' ? user.booth_id : booth_id ? Number(booth_id) : null;
    const txTime = transacted_at
      ? String(transacted_at).replace('T', ' ').slice(0, 19)
      : fmtDateTime(new Date());

    for (const item of items) {
      const ingId = Number(item.ingredient_id);
      const qty = Number(item.quantity);
      if (!ingId || qty <= 0) throw new Error('Số lượng phải lớn hơn 0.');

      if (mode === 'import_central') {
        const bal = adjustDemoStock(db, ingId, null, qty);
        db.stockTransactions.unshift({
          id: db.seq.tx++,
          ingredient_id: ingId,
          booth_id: null,
          transaction_type: 'import_central',
          direction: 'in',
          quantity: qty,
          unit_cost: item.unit_cost ?? null,
          balance_after: bal,
          performed_by: user.id,
          related_invoice_id: null,
          note: note || 'Nhập hàng kho tổng',
          transacted_at: txTime,
        });
      } else if (mode === 'export_central') {
        const bal = adjustDemoStock(db, ingId, null, -qty);
        db.stockTransactions.unshift({
          id: db.seq.tx++,
          ingredient_id: ingId,
          booth_id: null,
          transaction_type: 'export_central',
          direction: 'out',
          quantity: qty,
          unit_cost: item.unit_cost ?? null,
          balance_after: bal,
          performed_by: user.id,
          related_invoice_id: null,
          note: note || 'Xuất hàng kho tổng',
          transacted_at: txTime,
        });
      } else if (mode === 'transfer_to_booth') {
        if (!targetBoothId) throw new Error('Vui lòng chọn quầy hàng.');
        const cBal = adjustDemoStock(db, ingId, null, -qty);
        db.stockTransactions.unshift({
          id: db.seq.tx++,
          ingredient_id: ingId,
          booth_id: null,
          transaction_type: 'transfer_out_central',
          direction: 'out',
          quantity: qty,
          unit_cost: null,
          balance_after: cBal,
          performed_by: user.id,
          related_invoice_id: null,
          note: note || `Chuyển kho sang quầy #${targetBoothId}`,
          transacted_at: txTime,
        });
        const bBal = adjustDemoStock(db, ingId, targetBoothId, qty);
        db.stockTransactions.unshift({
          id: db.seq.tx++,
          ingredient_id: ingId,
          booth_id: targetBoothId,
          transaction_type: 'transfer_in_booth',
          direction: 'in',
          quantity: qty,
          unit_cost: null,
          balance_after: bBal,
          performed_by: user.id,
          related_invoice_id: null,
          note: note || 'Nhận chuyển hàng từ kho tổng',
          transacted_at: txTime,
        });
      } else if (mode === 'import_booth' || mode === 'export_booth') {
        if (!targetBoothId) throw new Error('Vui lòng chọn quầy hàng.');
        const isIn = mode === 'import_booth';
        const bBal = adjustDemoStock(db, ingId, targetBoothId, isIn ? qty : -qty);
        db.stockTransactions.unshift({
          id: db.seq.tx++,
          ingredient_id: ingId,
          booth_id: targetBoothId,
          transaction_type: mode,
          direction: isIn ? 'in' : 'out',
          quantity: qty,
          unit_cost: item.unit_cost ?? null,
          balance_after: bBal,
          performed_by: user.id,
          related_invoice_id: null,
          note: note || (isIn ? 'Nhập hàng tại quầy' : 'Xuất hàng tại quầy'),
          transacted_at: txTime,
        });
      }
    }
    saveDemoDb(db);
    return { message: 'Đã ghi nhận phiếu nhập/xuất kho (Demo).' } as T;
  }

  if (pathname === '/api/inventory/transactions' && method === 'GET') {
    requireRole(user, 'admin', 'manager');
    const scope = qs.get('scope');
    const boothId = qs.get('booth_id') ? Number(qs.get('booth_id')) : null;
    const ingId = qs.get('ingredient_id') ? Number(qs.get('ingredient_id')) : null;

    const filtered = db.stockTransactions
      .filter((t) => {
        if (user.role === 'manager') return t.booth_id === user.booth_id;
        if (scope === 'central') return t.booth_id === null;
        if (boothId) return t.booth_id === boothId;
        return true;
      })
      .filter((t) => (ingId ? t.ingredient_id === ingId : true))
      .sort((a, b) => (a.transacted_at < b.transacted_at ? 1 : a.transacted_at > b.transacted_at ? -1 : b.id - a.id))
      .slice(0, 200)
      .map((t) => {
        const ing = db.ingredients.find((i) => i.id === t.ingredient_id);
        const b = t.booth_id ? db.booths.find((x) => x.id === t.booth_id) : null;
        const u = db.users.find((x) => x.id === t.performed_by);
        return {
          ...t,
          ingredient_name: ing?.name || '',
          unit: ing?.unit || '',
          booth_name: b?.name || null,
          performed_by_name: u?.full_name || '',
          performed_by_username: u?.username || '',
        };
      });
    return { transactions: filtered } as T;
  }

  if (pathname === '/api/inventory/charts' && method === 'GET') {
    requireRole(user, 'admin', 'manager');
    const groupBy = qs.get('groupBy') || 'day';
    const scope = qs.get('scope') || 'all';
    const boothId = qs.get('booth_id') ? Number(qs.get('booth_id')) : null;
    const ingId = qs.get('ingredient_id') ? Number(qs.get('ingredient_id')) : null;

    const txs = db.stockTransactions
      .filter((t) => {
        if (user.role === 'manager') return t.booth_id === user.booth_id;
        if (scope === 'central') return t.booth_id === null;
        if (boothId) return t.booth_id === boothId;
        return true;
      })
      .filter((t) => (ingId ? t.ingredient_id === ingId : true));

    const map = new Map<string, { period: string; total_in: number; total_out: number; tx_count: number }>();
    for (const t of txs) {
      const p = periodKey(t.transacted_at, groupBy);
      const row = map.get(p) || { period: p, total_in: 0, total_out: 0, tx_count: 0 };
      if (t.direction === 'in') row.total_in += t.quantity;
      else row.total_out += t.quantity;
      row.tx_count++;
      map.set(p, row);
    }
    const timeline = [...map.values()]
      .sort((a, b) => a.period.localeCompare(b.period))
      .map((r) => ({
        ...r,
        total_in: Number(r.total_in.toFixed(2)),
        total_out: Number(r.total_out.toFixed(2)),
        net: Number((r.total_in - r.total_out).toFixed(2)),
      }));

    const activeBooths = db.booths.filter((b) => !b.is_deleted);
    const currentLevels = db.ingredients
      .filter((i) => i.is_active)
      .map((ing) => {
        let q = 0;
        if (user.role === 'manager' && user.booth_id) {
          q = db.stocks[`${ing.id}_booth_${user.booth_id}`] || 0;
        } else if (scope === 'central') {
          q = db.stocks[`${ing.id}_central`] || 0;
        } else if (boothId) {
          q = db.stocks[`${ing.id}_booth_${boothId}`] || 0;
        } else {
          q = (db.stocks[`${ing.id}_central`] || 0) + activeBooths.reduce((s, b) => s + (db.stocks[`${ing.id}_booth_${b.id}`] || 0), 0);
        }
        return { id: ing.id, name: ing.name, unit: ing.unit, quantity: Number(q.toFixed(2)) };
      });

    return { timeline, currentLevels } as T;
  }

  // ---------------- INVOICES ----------------
  const enrichInvoice = (inv: DemoInvoiceRecord) => {
    const b = db.booths.find((x) => x.id === inv.booth_id);
    const st = db.users.find((x) => x.id === inv.staff_id);
    const upd = inv.status_updated_by ? db.users.find((x) => x.id === inv.status_updated_by) : null;
    const sh = inv.shift_id ? db.shifts.find((x) => x.id === inv.shift_id) : null;
    return {
      ...inv,
      booth_name: b?.name || '',
      booth_address: b?.address || '',
      staff_name: st?.full_name || '',
      staff_username: st?.username || '',
      status_updated_by_name: upd?.full_name || null,
      shift_name: sh?.shift_name || null,
      shift_date: sh?.shift_date || null,
    };
  };

  if (pathname === '/api/invoices' && method === 'GET') {
    const status = qs.get('status');
    const boothId = user.role !== 'admin' ? user.booth_id : qs.get('booth_id') ? Number(qs.get('booth_id')) : null;
    const from = qs.get('from');
    const to = qs.get('to');
    const search = (qs.get('search') || '').trim().toLowerCase();

    const list = db.invoices
      .filter((i) => {
        if (boothId && i.booth_id !== boothId) return false;
        if (status && i.status !== status) return false;
        const d = i.created_at.slice(0, 10);
        if (from && d < from) return false;
        if (to && d > to) return false;
        return true;
      })
      .map(enrichInvoice)
      .filter((i) => {
        if (!search) return true;
        return (
          i.invoice_code.toLowerCase().includes(search) ||
          i.staff_name.toLowerCase().includes(search) ||
          (i.note || '').toLowerCase().includes(search)
        );
      })
      .sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : b.id - a.id));
    return { invoices: list } as T;
  }

  if (pathname === '/api/invoices' && method === 'POST') {
    const targetBoothId = user.role === 'admin' ? Number(body.booth_id) : user.booth_id;
    if (!targetBoothId) throw new Error('Vui lòng chọn quầy bán hàng.');
    if (!Array.isArray(body.items) || !body.items.length) throw new Error('Hoá đơn phải có ít nhất 1 món.');

    const preparedItems = body.items.map((reqItem: any) => {
      const m = db.menu.find((x) => x.id === Number(reqItem.menu_item_id) && !x.is_deleted);
      const qty = Math.floor(Number(reqItem.quantity));
      if (!m || qty <= 0) throw new Error('Món ăn hoặc số lượng không hợp lệ.');
      return {
        menu_item_id: m.id,
        item_name: m.name,
        unit_price: m.price,
        quantity: qty,
        subtotal: m.price * qty,
      };
    });

    const totalAmount = preparedItems.reduce((s: number, it: any) => s + it.subtotal, 0);
    const id = db.seq.invoice++;
    const now = new Date();
    const code = `HD-${todayStr().replace(/-/g, '')}-${String(id).padStart(4, '0')}`;

    let resolvedShiftId = body.shift_id ? Number(body.shift_id) : null;
    if (!resolvedShiftId) {
      const openSh = db.shifts.find(
        (s) => s.booth_id === targetBoothId && s.shift_date === todayStr() && s.status === 'open'
      );
      if (openSh) resolvedShiftId = openSh.id;
    }

    const inv: DemoInvoiceRecord = {
      id,
      invoice_code: code,
      booth_id: targetBoothId,
      shift_id: resolvedShiftId,
      staff_id: user.id,
      total_amount: totalAmount,
      status: body.status === 'paid' ? 'paid' : 'unpaid',
      payment_method: body.payment_method === 'transfer' ? 'transfer' : 'cash',
      note: body.note ? String(body.note).trim() : null,
      cancel_reason: null,
      status_updated_by: null,
      status_updated_at: null,
      created_at: fmtDateTime(now),
      items: preparedItems,
    };

    db.invoices.unshift(inv);
    applyInvoiceStockEffect(db, inv, user.id, 'deduct');
    saveDemoDb(db);
    return { message: 'Xuất hoá đơn thành công (Demo)!', invoice: enrichInvoice(inv) } as T;
  }

  const invQrMatch = pathname.match(/^\/api\/invoices\/(\d+)\/qr$/);
  if (invQrMatch && method === 'GET') {
    const inv = db.invoices.find((i) => i.id === Number(invQrMatch[1]));
    if (!inv) throw new Error('Không tìm thấy hoá đơn.');
    const bankCfg = resolveBankSetting(db, inv.booth_id);
    if (!bankCfg) {
      return { configured: false, invoice_code: inv.invoice_code, amount: inv.total_amount } as T;
    }
    const compactCode = inv.invoice_code.replace(/[^a-zA-Z0-9]/g, '');
    const transferContent = sanitizeAscii(`${bankCfg.transfer_prefix} ${compactCode}`, 50);
    const { payload, dataUrl } = await generateBrowserVietQr({
      bankBin: bankCfg.bank_bin,
      accountNumber: bankCfg.account_number,
      amount: inv.total_amount,
      description: transferContent,
    });
    return {
      configured: true,
      invoice_id: inv.id,
      invoice_code: inv.invoice_code,
      status: inv.status,
      amount: inv.total_amount,
      bank_bin: bankCfg.bank_bin,
      bank_short_name: bankCfg.bank_short_name,
      account_number: bankCfg.account_number,
      account_name: bankCfg.account_name,
      transfer_content: transferContent,
      qr_payload: payload,
      qr_data_url: dataUrl,
    } as T;
  }

  const invStatusMatch = pathname.match(/^\/api\/invoices\/(\d+)\/status$/);
  if (invStatusMatch && method === 'PATCH') {
    const inv = db.invoices.find((i) => i.id === Number(invStatusMatch[1]));
    if (!inv) throw new Error('Không tìm thấy hoá đơn.');
    const nextStatus = body.status as InvoiceStatus;
    if (!['unpaid', 'paid', 'cancelled'].includes(nextStatus)) {
      throw new Error('Trạng thái hoá đơn không hợp lệ.');
    }
    if (user.role === 'staff') {
      if (inv.status === 'cancelled' && nextStatus !== 'cancelled') {
        throw new Error('Nhân viên không thể khôi phục hoá đơn đã huỷ.');
      }
      if (inv.status === 'paid' && nextStatus === 'unpaid') {
        throw new Error('Nhân viên chỉ có thể chuyển hoá đơn sang Đã huỷ nếu xuất sai.');
      }
    }
    const prevStatus = inv.status;
    inv.status = nextStatus;
    inv.cancel_reason = nextStatus === 'cancelled' ? String(body.cancel_reason || 'Huỷ hoá đơn').trim() : null;
    inv.status_updated_by = user.id;
    inv.status_updated_at = fmtDateTime(new Date());

    if (prevStatus !== 'cancelled' && nextStatus === 'cancelled') {
      applyInvoiceStockEffect(db, inv, user.id, 'restore');

      // Notify all active Admins + Managers of this booth (excluding actor)
      const recipients = db.users.filter(
        (u) =>
          u.is_active &&
          u.id !== user.id &&
          (u.role === 'admin' || (u.role === 'manager' && u.booth_id === inv.booth_id))
      );
      if (recipients.length) {
        const boothObj = db.booths.find((b) => b.id === inv.booth_id);
        const boothName = boothObj?.name || `Quầy #${inv.booth_id}`;
        const formattedTotal = `${Math.round(inv.total_amount).toLocaleString('vi-VN')}đ`;
        const actorRoleText =
          user.role === 'staff' ? 'Nhân viên' : user.role === 'manager' ? 'Quản lý' : 'Admin';
        const title = `Huỷ hoá đơn ${inv.invoice_code} (${formattedTotal})`;
        const message = `${actorRoleText} ${user.full_name} tại ${boothName} đã huỷ hoá đơn ${inv.invoice_code} trị giá ${formattedTotal}. Lý do: ${inv.cancel_reason}`;
        const createdAt = fmtDateTime(new Date());

        for (const rec of recipients) {
          db.notifications.unshift({
            id: db.seq.notification++,
            recipient_user_id: rec.id,
            type: 'invoice_cancelled',
            title,
            message,
            invoice_id: inv.id,
            booth_id: inv.booth_id,
            actor_user_id: user.id,
            is_read: false,
            read_at: null,
            created_at: createdAt,
          });
        }
      }
    } else if (prevStatus === 'cancelled' && nextStatus !== 'cancelled') {
      applyInvoiceStockEffect(db, inv, user.id, 'deduct');
    }
    saveDemoDb(db);
    return { message: 'Đã cập nhật trạng thái hoá đơn (Demo).' } as T;
  }

  // ---------------- NOTIFICATIONS ----------------
  if (pathname === '/api/notifications' && method === 'GET') {
    requireRole(user, 'admin', 'manager');
    const mine = db.notifications
      .filter((n) => n.recipient_user_id === user.id)
      .sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : b.id - a.id));

    const unread_count = mine.filter((n) => !n.is_read).length;
    const notifications = mine.slice(0, 40).map((n) => {
      const b = n.booth_id ? db.booths.find((x) => x.id === n.booth_id) : null;
      const inv = n.invoice_id ? db.invoices.find((x) => x.id === n.invoice_id) : null;
      const actor = n.actor_user_id ? db.users.find((x) => x.id === n.actor_user_id) : null;
      return {
        ...n,
        booth_name: b?.name || null,
        invoice_code: inv?.invoice_code || null,
        invoice_total: inv ? inv.total_amount : null,
        actor_name: actor?.full_name || null,
        actor_role: actor?.role || null,
      };
    });
    return { unread_count, notifications } as T;
  }

  if (pathname === '/api/notifications/read-all' && method === 'POST') {
    requireRole(user, 'admin', 'manager');
    const nowStr = fmtDateTime(new Date());
    for (const n of db.notifications) {
      if (n.recipient_user_id === user.id && !n.is_read) {
        n.is_read = true;
        n.read_at = nowStr;
      }
    }
    saveDemoDb(db);
    return { message: 'Đã đánh dấu đọc tất cả (Demo).' } as T;
  }

  const notifReadMatch = pathname.match(/^\/api\/notifications\/(\d+)\/read$/);
  if (notifReadMatch && method === 'PATCH') {
    requireRole(user, 'admin', 'manager');
    const target = db.notifications.find(
      (n) => n.id === Number(notifReadMatch[1]) && n.recipient_user_id === user.id
    );
    if (target) {
      target.is_read = true;
      target.read_at = fmtDateTime(new Date());
      saveDemoDb(db);
    }
    return { message: 'Đã đánh dấu đã đọc (Demo).' } as T;
  }

  // ---------------- CAMERAS (MediaMTX) ----------------
  const sanitizeCamPath = (input: string) =>
    String(input || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_\-/]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^[-/]+|[-/]+$/g, '')
      .slice(0, 100);

  if (pathname === '/api/cameras' && method === 'GET') {
    requireRole(user, 'admin', 'manager');
    const bFilter =
      user.role === 'manager'
        ? user.booth_id
        : qs.get('booth_id')
        ? Number(qs.get('booth_id'))
        : null;
    const isAdmin = user.role === 'admin';
    const list = db.cameras
      .filter((c) => {
        const b = db.booths.find((x) => x.id === c.booth_id && !x.is_deleted);
        if (!b) return false;
        if (bFilter && c.booth_id !== bFilter) return false;
        if (!isAdmin && !c.is_active) return false;
        return true;
      })
      .map((c) => {
        const b = db.booths.find((x) => x.id === c.booth_id);
        return {
          ...c,
          booth_name: b?.name || '',
          booth_address: b?.address || '',
          booth_status: b?.status || 'active',
          rtsp_url: isAdmin ? c.rtsp_url : null,
          has_rtsp: Boolean(c.rtsp_url),
        };
      });
    return { cameras: list } as T;
  }

  if (pathname === '/api/cameras/mediamtx-config' && method === 'GET') {
    requireRole(user, 'admin');
    const active = db.cameras.filter((c) => c.is_active);
    const lines = [
      '# GB HotDog — File cấu hình MediaMTX (Demo Export)',
      'logLevel: info',
      'api: yes',
      'apiAddress: 127.0.0.1:9997',
      'rtsp: yes',
      'rtspAddress: :8554',
      'webrtc: yes',
      'webrtcAddress: :8889',
      'webrtcAllowOrigin: "*"',
      'webrtcLocalUDPAddress: :8189',
      'hls: yes',
      'hlsAddress: :8888',
      'hlsAllowOrigin: "*"',
      '',
      'paths:',
    ];
    for (const c of active) {
      const b = db.booths.find((x) => x.id === c.booth_id);
      lines.push(`  # ${b?.name || ''} — ${c.name}`);
      lines.push(`  ${c.stream_path}:`);
      lines.push(`    source: '${c.rtsp_url || 'publisher'}'`);
      lines.push('    sourceOnDemand: yes');
      lines.push('    sourceOnDemandCloseAfter: 20s');
      lines.push('    rtspTransport: tcp');
      lines.push('    record: no');
      lines.push('');
    }
    return { filename: 'mediamtx.yml', camera_count: active.length, yaml: lines.join('\n') } as T;
  }

  if (pathname === '/api/cameras/sync-mediamtx' && method === 'POST') {
    requireRole(user, 'admin');
    const count = db.cameras.filter((c) => c.is_active && c.rtsp_url).length;
    return {
      message: `Đã mô phỏng đồng bộ ${count} camera sang MediaMTX Control API (Chế độ Demo).`,
      synced: count,
      failed: [],
    } as T;
  }

  if (pathname === '/api/cameras' && method === 'POST') {
    requireRole(user, 'admin');
    if (!body.booth_id) throw new Error('Vui lòng chọn điểm bán.');
    if (!body.name || !String(body.name).trim()) throw new Error('Vui lòng nhập tên camera.');
    const cleanPath = sanitizeCamPath(body.stream_path || `booth${body.booth_id}-${body.name}`);
    if (!cleanPath) throw new Error('Stream path không hợp lệ.');
    if (db.cameras.some((c) => c.stream_path === cleanPath)) {
      throw new Error('Stream path này đã được dùng bởi camera khác.');
    }
    const newId = db.seq.camera++;
    db.cameras.push({
      id: newId,
      booth_id: Number(body.booth_id),
      name: String(body.name).trim(),
      stream_path: cleanPath,
      rtsp_url: body.rtsp_url ? String(body.rtsp_url).trim() : null,
      mediamtx_host: body.mediamtx_host ? String(body.mediamtx_host).trim() : null,
      webrtc_port: Number(body.webrtc_port || 8889),
      hls_port: Number(body.hls_port || 8888),
      playback_mode: ['whep', 'iframe', 'hls'].includes(body.playback_mode) ? body.playback_mode : 'whep',
      is_active: body.is_active !== false,
      notes: body.notes ? String(body.notes).trim() : null,
      created_at: fmtDateTime(new Date()),
    });
    saveDemoDb(db);
    return { id: newId, stream_path: cleanPath, message: 'Đã thêm camera mới (Demo).' } as T;
  }

  const camMatch = pathname.match(/^\/api\/cameras\/(\d+)$/);
  if (camMatch && method === 'PUT') {
    requireRole(user, 'admin');
    const cam = db.cameras.find((c) => c.id === Number(camMatch[1]));
    if (!cam) throw new Error('Không tìm thấy camera.');
    if (body.booth_id !== undefined) cam.booth_id = Number(body.booth_id);
    if (body.name !== undefined) cam.name = String(body.name).trim();
    if (body.stream_path !== undefined) {
      const cleanPath = sanitizeCamPath(body.stream_path);
      if (db.cameras.some((c) => c.stream_path === cleanPath && c.id !== cam.id)) {
        throw new Error('Stream path bị trùng với camera khác.');
      }
      cam.stream_path = cleanPath;
    }
    if (body.rtsp_url !== undefined) cam.rtsp_url = body.rtsp_url ? String(body.rtsp_url).trim() : null;
    if (body.mediamtx_host !== undefined) cam.mediamtx_host = body.mediamtx_host ? String(body.mediamtx_host).trim() : null;
    if (body.webrtc_port !== undefined) cam.webrtc_port = Number(body.webrtc_port || 8889);
    if (body.hls_port !== undefined) cam.hls_port = Number(body.hls_port || 8888);
    if (['whep', 'iframe', 'hls'].includes(body.playback_mode)) cam.playback_mode = body.playback_mode;
    if (body.is_active !== undefined) cam.is_active = Boolean(body.is_active);
    if (body.notes !== undefined) cam.notes = body.notes ? String(body.notes).trim() : null;
    saveDemoDb(db);
    return { message: 'Đã cập nhật camera (Demo).' } as T;
  }

  if (camMatch && method === 'DELETE') {
    requireRole(user, 'admin');
    db.cameras = db.cameras.filter((c) => c.id !== Number(camMatch[1]));
    saveDemoDb(db);
    return { message: 'Đã xoá camera (Demo).' } as T;
  }

  // ---------------- PAYMENTS / BANK QR ----------------
  if (pathname === '/api/payments/banks' && method === 'GET') {
    return { banks: VIETNAM_BANKS } as T;
  }

  if (pathname === '/api/payments/bank-settings' && method === 'GET') {
    return { settings: db.bankSettings } as T;
  }

  if (pathname === '/api/payments/bank-settings' && method === 'PUT') {
    requireRole(user, 'admin');
    const cleanBin = String(body.bank_bin || '').replace(/\D/g, '');
    const cleanAcc = String(body.account_number || '').replace(/\s+/g, '');
    const cleanName = sanitizeAscii(body.account_name || '', 120).toUpperCase();
    const cleanPrefix = sanitizeAscii(body.transfer_prefix || 'GBHD', 20).toUpperCase() || 'GBHD';
    if (!cleanBin || cleanBin.length < 6) throw new Error('Mã BIN ngân hàng không hợp lệ.');
    if (!cleanAcc) throw new Error('Vui lòng nhập số tài khoản.');
    if (!cleanName) throw new Error('Vui lòng nhập tên chủ tài khoản.');

    const targetBoothId = body.booth_id ? Number(body.booth_id) : null;
    const scopeKey = targetBoothId ? `booth_${targetBoothId}` : 'default';
    const boothObj = targetBoothId ? db.booths.find((b) => b.id === targetBoothId) : null;
    const bankMeta = VIETNAM_BANKS.find((b) => b.bin === cleanBin);
    const shortName = String(body.bank_short_name || bankMeta?.shortName || `BIN ${cleanBin}`).trim();

    const existing = db.bankSettings.find((s) => s.scope_key === scopeKey);
    if (existing) {
      existing.bank_bin = cleanBin;
      existing.bank_short_name = shortName;
      existing.account_number = cleanAcc;
      existing.account_name = cleanName;
      existing.transfer_prefix = cleanPrefix;
      existing.is_enabled = body.is_enabled !== false;
      existing.updated_by_name = user.full_name;
      existing.updated_at = fmtDateTime(new Date());
    } else {
      db.bankSettings.push({
        id: db.seq.bank++,
        booth_id: targetBoothId,
        booth_name: boothObj?.name || null,
        scope_key: scopeKey,
        bank_bin: cleanBin,
        bank_short_name: shortName,
        account_number: cleanAcc,
        account_name: cleanName,
        transfer_prefix: cleanPrefix,
        is_enabled: body.is_enabled !== false,
        updated_by_name: user.full_name,
        updated_at: fmtDateTime(new Date()),
      });
    }
    saveDemoDb(db);
    return { message: 'Đã lưu cấu hình tài khoản ngân hàng (Demo)!' } as T;
  }

  const bankDelMatch = pathname.match(/^\/api\/payments\/bank-settings\/(.+)$/);
  if (bankDelMatch && method === 'DELETE') {
    requireRole(user, 'admin');
    const key = decodeURIComponent(bankDelMatch[1]);
    db.bankSettings = db.bankSettings.filter((s) => s.scope_key !== key);
    saveDemoDb(db);
    return { message: 'Đã xoá cấu hình ngân hàng (Demo).' } as T;
  }

  if (pathname === '/api/payments/preview-qr' && method === 'POST') {
    let bankCfg: any = null;
    if (body.bank_bin && body.account_number) {
      bankCfg = {
        bank_bin: body.bank_bin,
        bank_short_name: body.bank_short_name || 'Ngân hàng',
        account_number: body.account_number,
        account_name: sanitizeAscii(body.account_name || '', 120).toUpperCase(),
        transfer_prefix: sanitizeAscii(body.transfer_prefix || 'GBHD', 20).toUpperCase() || 'GBHD',
      };
    } else {
      const targetBooth = user.role === 'admin' ? Number(body.booth_id || 0) : user.booth_id;
      bankCfg = resolveBankSetting(db, targetBooth || null);
    }
    if (!bankCfg) return { configured: false } as T;

    const cleanAmount = Math.round(Number(body.amount || 0));
    const desc = sanitizeAscii(body.description || `${bankCfg.transfer_prefix} THANH TOAN HOTDOG`, 50);
    const { payload, dataUrl } = await generateBrowserVietQr({
      bankBin: bankCfg.bank_bin,
      accountNumber: bankCfg.account_number,
      amount: cleanAmount,
      description: desc,
    });
    return {
      configured: true,
      amount: cleanAmount,
      bank_bin: bankCfg.bank_bin,
      bank_short_name: bankCfg.bank_short_name,
      account_number: bankCfg.account_number,
      account_name: bankCfg.account_name,
      transfer_content: desc,
      qr_payload: payload,
      qr_data_url: dataUrl,
    } as T;
  }

  // ---------------- ANALYTICS ----------------
  if (pathname === '/api/analytics/revenue' && method === 'GET') {
    requireRole(user, 'admin', 'manager');
    const groupBy = qs.get('groupBy') || 'day';
    const boothId = user.role === 'manager' ? user.booth_id : qs.get('booth_id') ? Number(qs.get('booth_id')) : null;
    const from = qs.get('from');
    const to = qs.get('to');
    const tStr = todayStr();

    const invs = db.invoices.filter((i) => {
      if (boothId && i.booth_id !== boothId) return false;
      const d = i.created_at.slice(0, 10);
      if (from && d < from) return false;
      if (to && d > to) return false;
      return true;
    });

    const paid = invs.filter((i) => i.status === 'paid');
    const unpaid = invs.filter((i) => i.status === 'unpaid');
    const cancelled = invs.filter((i) => i.status === 'cancelled');

    const total_revenue = paid.reduce((s, i) => s + i.total_amount, 0);
    const today_revenue = paid.filter((i) => i.created_at.startsWith(tStr)).reduce((s, i) => s + i.total_amount, 0);
    const total_items_sold = paid.reduce((s, i) => s + i.items.reduce((a, it) => a + it.quantity, 0), 0);

    // Timeline
    const tMap = new Map<string, { period: string; revenue: number; unpaid_amount: number; paid_count: number; cancelled_count: number }>();
    for (const i of invs) {
      const p = periodKey(i.created_at, groupBy);
      const row = tMap.get(p) || { period: p, revenue: 0, unpaid_amount: 0, paid_count: 0, cancelled_count: 0 };
      if (i.status === 'paid') {
        row.revenue += i.total_amount;
        row.paid_count++;
      } else if (i.status === 'unpaid') {
        row.unpaid_amount += i.total_amount;
      } else {
        row.cancelled_count++;
      }
      tMap.set(p, row);
    }

    // By Booth
    const visibleBooths = db.booths.filter((b) => !b.is_deleted && (!boothId || b.id === boothId));
    const byBooth = visibleBooths
      .map((b) => {
        const bInvs = invs.filter((i) => i.booth_id === b.id);
        return {
          booth_id: b.id,
          booth_name: b.name,
          address: b.address,
          status: b.status,
          revenue: bInvs.filter((i) => i.status === 'paid').reduce((s, i) => s + i.total_amount, 0),
          unpaid_amount: bInvs.filter((i) => i.status === 'unpaid').reduce((s, i) => s + i.total_amount, 0),
          paid_count: bInvs.filter((i) => i.status === 'paid').length,
          cancelled_count: bInvs.filter((i) => i.status === 'cancelled').length,
        };
      })
      .sort((a, b) => b.revenue - a.revenue);

    // By Shift
    const shiftIds = [...new Set(invs.map((i) => i.shift_id).filter(Boolean))] as number[];
    const byShift = shiftIds
      .map((sid) => {
        const sh = db.shifts.find((s) => s.id === sid);
        if (!sh) return null;
        const b = db.booths.find((x) => x.id === sh.booth_id);
        const sInvs = invs.filter((i) => i.shift_id === sid);
        return {
          shift_id: sh.id,
          shift_date: sh.shift_date,
          shift_name: sh.shift_name,
          start_time: sh.start_time,
          end_time: sh.end_time,
          booth_name: b?.name || '',
          revenue: sInvs.filter((i) => i.status === 'paid').reduce((s, i) => s + i.total_amount, 0),
          paid_count: sInvs.filter((i) => i.status === 'paid').length,
          cancelled_count: sInvs.filter((i) => i.status === 'cancelled').length,
        };
      })
      .filter(Boolean);

    // By Staff
    const staffIds = [...new Set(invs.map((i) => i.staff_id))];
    const byStaff = staffIds
      .map((uid) => {
        const u = db.users.find((x) => x.id === uid);
        if (!u) return null;
        const b = u.booth_id ? db.booths.find((x) => x.id === u.booth_id) : null;
        const uInvs = invs.filter((i) => i.staff_id === uid);
        return {
          staff_id: u.id,
          staff_name: u.full_name,
          username: u.username,
          role: u.role,
          booth_name: b?.name || null,
          revenue: uInvs.filter((i) => i.status === 'paid').reduce((s, i) => s + i.total_amount, 0),
          paid_count: uInvs.filter((i) => i.status === 'paid').length,
          cancelled_count: uInvs.filter((i) => i.status === 'cancelled').length,
        };
      })
      .filter(Boolean)
      .sort((a: any, b: any) => b.revenue - a.revenue);

    // Top Items
    const itemMap = new Map<string, { item_name: string; total_qty: number; total_revenue: number }>();
    for (const i of paid) {
      for (const it of i.items) {
        const cur = itemMap.get(it.item_name) || { item_name: it.item_name, total_qty: 0, total_revenue: 0 };
        cur.total_qty += it.quantity;
        cur.total_revenue += it.subtotal;
        itemMap.set(it.item_name, cur);
      }
    }

    return {
      summary: {
        total_revenue,
        unpaid_amount: unpaid.reduce((s, i) => s + i.total_amount, 0),
        cancelled_amount: cancelled.reduce((s, i) => s + i.total_amount, 0),
        paid_count: paid.length,
        unpaid_count: unpaid.length,
        cancelled_count: cancelled.length,
        today_revenue,
        avg_order_value: paid.length > 0 ? Math.round(total_revenue / paid.length) : 0,
        total_items_sold,
      },
      timeline: [...tMap.values()].sort((a, b) => a.period.localeCompare(b.period)),
      byBooth,
      byShift,
      byStaff,
      topItems: [...itemMap.values()].sort((a, b) => b.total_qty - a.total_qty),
    } as T;
  }

  throw new Error(`Endpoint Demo chưa hỗ trợ: ${method} ${pathname}`);
}
