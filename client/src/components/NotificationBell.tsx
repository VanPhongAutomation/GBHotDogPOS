import { useEffect, useRef, useState } from 'react';
import { Ban, Bell, CheckCheck, X } from 'lucide-react';
import { AppNotification, User } from '../types';
import { apiFetch, formatDateTime } from '../api';

interface Props {
  user: User;
  onOpenInvoices: () => void;
}

export default function NotificationBell({ user, onOpenInvoices }: Props) {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [toast, setToast] = useState<AppNotification | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const initializedRef = useRef(false);
  const seenIdsRef = useRef<Set<number>>(new Set());

  const eligible = user.role === 'admin' || user.role === 'manager';

  async function fetchNotifications() {
    if (!eligible) return;
    try {
      const res = await apiFetch<{ unread_count: number; notifications: AppNotification[] }>(
        '/api/notifications'
      );
      setUnreadCount(res.unread_count);
      setNotifications(res.notifications);

      if (!initializedRef.current) {
        initializedRef.current = true;
        for (const n of res.notifications) seenIdsRef.current.add(n.id);
      } else {
        const newestUnread = res.notifications.find((n) => !n.is_read && !seenIdsRef.current.has(n.id));
        for (const n of res.notifications) seenIdsRef.current.add(n.id);
        if (newestUnread) {
          setToast(newestUnread);
        }
      }
    } catch {
      // silent background polling failure
    }
  }

  useEffect(() => {
    initializedRef.current = false;
    seenIdsRef.current = new Set();
    fetchNotifications();

    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchNotifications();
      }
    }, 15000);
    return () => clearInterval(timer);
  }, [user.id, user.role]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 7000);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  if (!eligible) return null;

  async function handleReadOne(n: AppNotification) {
    if (!n.is_read) {
      try {
        await apiFetch(`/api/notifications/${n.id}/read`, { method: 'PATCH' });
        setNotifications((prev) => prev.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)));
        setUnreadCount((c) => Math.max(0, c - 1));
      } catch {
        // ignore
      }
    }
    setOpen(false);
    setToast(null);
    onOpenInvoices();
  }

  async function handleReadAll() {
    try {
      await apiFetch('/api/notifications/read-all', { method: 'POST' });
      setNotifications((prev) => prev.map((x) => ({ ...x, is_read: true })));
      setUnreadCount(0);
    } catch {
      // ignore
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) fetchNotifications();
        }}
        className="relative inline-flex items-center justify-center rounded-xl border border-stone-200 bg-white p-2 text-stone-600 hover:bg-stone-100 hover:text-stone-900 transition cursor-pointer"
        title="Thông báo huỷ đơn"
        aria-label="Thông báo"
      >
        <Bell className="h-4.5 w-4.5" />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-extrabold text-white shadow-sm ring-2 ring-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown / Mobile Floating Panel */}
      {open && (
        <div className="fixed left-3 right-3 top-14 sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96 z-50 overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl">
          <div className="flex items-center justify-between border-b border-stone-200 bg-stone-50 px-4 py-3">
            <div>
              <div className="text-xs font-extrabold text-stone-900">
                Thông báo huỷ đơn {unreadCount > 0 ? `(${unreadCount} mới)` : ''}
              </div>
              <div className="text-[11px] text-stone-500">
                {user.role === 'admin'
                  ? 'Phạm vi: Tất cả quầy toàn chuỗi'
                  : `Phạm vi: ${user.booth_name || 'Quầy quản lý'}`}
              </div>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleReadAll}
                className="inline-flex items-center gap-1 rounded-lg bg-white border border-stone-200 px-2.5 py-1 text-[11px] font-bold text-stone-700 hover:bg-stone-100 cursor-pointer"
              >
                <CheckCheck className="h-3.5 w-3.5 text-emerald-600" /> Đọc tất cả
              </button>
            )}
          </div>

          <div className="max-h-[65vh] sm:max-h-96 overflow-y-auto divide-y divide-stone-100">
            {notifications.length === 0 ? (
              <div className="px-4 py-10 text-center text-xs text-stone-400">
                Chưa có thông báo huỷ hoá đơn nào.
              </div>
            ) : (
              notifications.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => handleReadOne(n)}
                  className={`flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-stone-50 cursor-pointer ${
                    n.is_read ? 'bg-white' : 'bg-red-50/50'
                  }`}
                >
                  <div
                    className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                      n.is_read ? 'bg-stone-100 text-stone-400' : 'bg-red-100 text-red-600'
                    }`}
                  >
                    <Ban className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs truncate ${
                          n.is_read ? 'font-semibold text-stone-700' : 'font-extrabold text-stone-900'
                        }`}
                      >
                        {n.title}
                      </span>
                      {!n.is_read && (
                        <span className="h-2 w-2 shrink-0 rounded-full bg-red-600" />
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-stone-600 leading-relaxed">{n.message}</p>
                    <div className="mt-1 flex items-center justify-between text-[10px] text-stone-400">
                      <span>{n.booth_name || ''}</span>
                      <span>{formatDateTime(n.created_at)}</span>
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* Real-time Toast Alert when a new cancel notification arrives */}
      {toast && (
        <div className="fixed bottom-4 right-4 left-4 sm:left-auto sm:w-96 z-50 rounded-2xl border border-red-200 bg-white p-4 shadow-2xl ring-1 ring-red-100">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-600">
              <Ban className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-extrabold text-red-700">Cảnh báo huỷ đơn mới!</div>
              <div className="mt-0.5 text-xs font-bold text-stone-900">{toast.title}</div>
              <p className="mt-0.5 text-[11px] text-stone-600 line-clamp-2">{toast.message}</p>
              <button
                type="button"
                onClick={() => handleReadOne(toast)}
                className="mt-2 text-[11px] font-bold text-red-600 hover:underline cursor-pointer"
              >
                Xem hoá đơn ngay →
              </button>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="rounded-lg p-1 text-stone-400 hover:bg-stone-100 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
