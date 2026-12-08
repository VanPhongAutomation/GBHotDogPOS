export type UserRole = 'admin' | 'manager' | 'staff';

export interface User {
  id: number;
  username: string;
  full_name: string;
  role: UserRole;
  booth_id: number | null;
  booth_name?: string | null;
  booth_address?: string | null;
  booth_status?: 'active' | 'closed' | null;
  phone?: string | null;
  is_active?: boolean;
  must_change_password?: boolean;
  created_at?: string;
}

export interface BoothStaff {
  id: number;
  username: string;
  full_name: string;
  role: UserRole;
  phone?: string | null;
}

export interface Booth {
  id: number;
  name: string;
  address: string;
  status: 'active' | 'closed';
  phone?: string | null;
  today_revenue: number;
  today_paid_count: number;
  today_unpaid_count: number;
  managers: BoothStaff[];
  staff: BoothStaff[];
}

export interface RecipeItem {
  ingredient_id: number;
  ingredient_name?: string;
  unit?: string;
  quantity_required: number;
}

export interface MenuItem {
  id: number;
  name: string;
  description: string | null;
  price: number;
  image_url: string | null;
  category: string;
  is_available: boolean;
  recipes: RecipeItem[];
}

export interface Ingredient {
  id: number;
  name: string;
  unit: string;
  min_stock_central: number;
  min_stock_booth: number;
}

export interface InventorySummaryItem {
  id: number;
  name: string;
  unit: string;
  min_stock_central: number;
  min_stock_booth: number;
  central_qty: number | null;
  by_booth: Record<number, number>;
  booths_total: number;
  total_qty: number;
  is_low_central: boolean;
  low_booths: string[];
}

export interface StockTransaction {
  id: number;
  ingredient_id: number;
  ingredient_name: string;
  unit: string;
  booth_id: number | null;
  booth_name: string | null;
  transaction_type: string;
  direction: 'in' | 'out';
  quantity: number;
  unit_cost: number | null;
  balance_after: number;
  performed_by: number;
  performed_by_name: string;
  performed_by_username: string;
  related_invoice_id: number | null;
  note: string | null;
  transacted_at: string;
}

export interface Shift {
  id: number;
  booth_id: number;
  booth_name: string;
  shift_date: string;
  shift_name: string;
  start_time: string;
  end_time: string;
  status: 'scheduled' | 'open' | 'closed';
  notes: string | null;
  revenue: number;
  paid_count: number;
  unpaid_count: number;
  staff: { id: number; username: string; full_name: string; role: UserRole }[];
}

export type InvoiceStatus = 'unpaid' | 'paid' | 'cancelled';

export interface InvoiceItem {
  id?: number;
  menu_item_id: number | null;
  item_name: string;
  unit_price: number;
  quantity: number;
  subtotal: number;
}

export interface Invoice {
  id: number;
  invoice_code: string;
  booth_id: number;
  booth_name: string;
  booth_address?: string;
  shift_id: number | null;
  shift_name?: string | null;
  shift_date?: string | null;
  staff_id: number;
  staff_name: string;
  staff_username?: string;
  total_amount: number;
  status: InvoiceStatus;
  payment_method: 'cash' | 'transfer';
  note: string | null;
  cancel_reason: string | null;
  status_updated_by_name?: string | null;
  status_updated_at?: string | null;
  created_at: string;
  items: InvoiceItem[];
}

export interface RevenueAnalytics {
  summary: {
    total_revenue: number;
    unpaid_amount: number;
    cancelled_amount: number;
    paid_count: number;
    unpaid_count: number;
    cancelled_count: number;
    today_revenue: number;
    avg_order_value: number;
    total_items_sold: number;
  };
  timeline: {
    period: string;
    revenue: number;
    unpaid_amount: number;
    paid_count: number;
    cancelled_count: number;
  }[];
  byBooth: {
    booth_id: number;
    booth_name: string;
    address: string;
    status: string;
    revenue: number;
    unpaid_amount: number;
    paid_count: number;
    cancelled_count: number;
  }[];
  byShift: {
    shift_id: number;
    shift_date: string;
    shift_name: string;
    start_time: string;
    end_time: string;
    booth_name: string;
    revenue: number;
    paid_count: number;
    cancelled_count: number;
  }[];
  byStaff: {
    staff_id: number;
    staff_name: string;
    username: string;
    role: string;
    booth_name: string | null;
    revenue: number;
    paid_count: number;
    cancelled_count: number;
  }[];
  topItems: {
    item_name: string;
    total_qty: number;
    total_revenue: number;
  }[];
}

export interface VietnamBank {
  code: string;
  shortName: string;
  bin: string;
}

export interface BankSetting {
  id: number;
  booth_id: number | null;
  booth_name: string | null;
  scope_key: string;
  bank_bin: string;
  bank_short_name: string;
  account_number: string;
  account_name: string;
  transfer_prefix: string;
  is_enabled: boolean;
  updated_by_name?: string | null;
  updated_at?: string;
}

export interface InvoiceQrData {
  configured: boolean;
  invoice_id?: number;
  invoice_code?: string;
  status?: InvoiceStatus;
  amount: number;
  bank_bin?: string;
  bank_short_name?: string;
  account_number?: string;
  account_name?: string;
  transfer_content?: string;
  qr_payload?: string;
  qr_data_url?: string;
}

export interface AppNotification {
  id: number;
  type: string;
  title: string;
  message: string;
  invoice_id: number | null;
  invoice_code?: string | null;
  invoice_total?: number | null;
  booth_id: number | null;
  booth_name?: string | null;
  actor_user_id: number | null;
  actor_name?: string | null;
  actor_role?: string | null;
  is_read: boolean;
  read_at?: string | null;
  created_at: string;
}

export type CameraPlaybackMode = 'whep' | 'iframe' | 'hls';

export interface BoothCamera {
  id: number;
  booth_id: number;
  booth_name: string;
  booth_address?: string;
  booth_status?: 'active' | 'closed';
  name: string;
  stream_path: string;
  rtsp_url?: string | null;
  has_rtsp?: boolean;
  mediamtx_host?: string | null;
  webrtc_port: number;
  hls_port: number;
  playback_mode: CameraPlaybackMode;
  is_active: boolean;
  notes?: string | null;
  created_at?: string;
}
