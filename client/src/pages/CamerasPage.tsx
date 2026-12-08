import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  HardDrive,
  LayoutGrid,
  Pencil,
  Plus,
  RefreshCw,
  Server,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { Booth, BoothCamera, CameraPlaybackMode, User } from '../types';
import { apiFetch } from '../api';
import CameraPlayer from '../components/CameraPlayer';

interface Props {
  user: User;
  initialBoothId?: number | null;
}

const RTSP_TEMPLATES = [
  { label: 'TP-Link Tapo (Sub-stream)', url: 'rtsp://USER:PASS@192.168.1.50:554/stream2' },
  { label: 'Hikvision (Sub-stream)', url: 'rtsp://admin:PASS@192.168.1.50:554/Streaming/Channels/102' },
  { label: 'Dahua / Imou (Sub-stream)', url: 'rtsp://admin:PASS@192.168.1.50:554/cam/realmonitor?channel=1&subtype=1' },
  { label: 'Ezviz (H.264)', url: 'rtsp://admin:VERIFY_CODE@192.168.1.50:554/h264_stream' },
];

export default function CamerasPage({ user, initialBoothId }: Props) {
  const [cameras, setCameras] = useState<BoothCamera[]>([]);
  const [booths, setBooths] = useState<Booth[]>([]);
  const [filterBoothId, setFilterBoothId] = useState<string>(
    initialBoothId ? String(initialBoothId) : ''
  );
  const [gridCols, setGridCols] = useState<1 | 2 | 3>(2);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [syncing, setSyncing] = useState(false);

  // Admin Add/Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<BoothCamera | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    booth_id: '',
    name: '',
    stream_path: '',
    rtsp_url: '',
    mediamtx_host: '',
    webrtc_port: '8889',
    hls_port: '8888',
    playback_mode: 'whep' as CameraPlaybackMode,
    is_active: true,
    notes: 'Lưu trữ thẻ nhớ microSD tại camera',
  });

  useEffect(() => {
    if (initialBoothId) {
      setFilterBoothId(String(initialBoothId));
    }
  }, [initialBoothId]);

  async function loadAll() {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      if (user.role === 'admin' && filterBoothId) qs.set('booth_id', filterBoothId);
      const reqs: Promise<any>[] = [
        apiFetch<{ cameras: BoothCamera[] }>(`/api/cameras?${qs.toString()}`),
      ];
      if (user.role === 'admin') {
        reqs.push(apiFetch<{ booths: Booth[] }>('/api/booths'));
      }
      const [cRes, bRes] = await Promise.all(reqs);
      setCameras(cRes.cameras);
      if (bRes) setBooths(bRes.booths);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, [filterBoothId]);

  function openCreate() {
    setEditing(null);
    const defaultBooth = filterBoothId || (booths[0] ? String(booths[0].id) : '');
    const nextNum = cameras.length + 1;
    setForm({
      booth_id: defaultBooth,
      name: `Camera quầy ${nextNum}`,
      stream_path: `quay${defaultBooth || 1}-cam${nextNum}`,
      rtsp_url: '',
      mediamtx_host: '',
      webrtc_port: '8889',
      hls_port: '8888',
      playback_mode: 'whep',
      is_active: true,
      notes: 'Lưu trữ thẻ nhớ microSD tại camera',
    });
    setModalOpen(true);
  }

  function openEdit(cam: BoothCamera) {
    setEditing(cam);
    setForm({
      booth_id: String(cam.booth_id),
      name: cam.name,
      stream_path: cam.stream_path,
      rtsp_url: cam.rtsp_url || '',
      mediamtx_host: cam.mediamtx_host || '',
      webrtc_port: String(cam.webrtc_port || 8889),
      hls_port: String(cam.hls_port || 8888),
      playback_mode: cam.playback_mode || 'whep',
      is_active: cam.is_active,
      notes: cam.notes || '',
    });
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const payload = {
        booth_id: Number(form.booth_id),
        name: form.name.trim(),
        stream_path: form.stream_path.trim(),
        rtsp_url: form.rtsp_url.trim() || null,
        mediamtx_host: form.mediamtx_host.trim() || null,
        webrtc_port: Number(form.webrtc_port || 8889),
        hls_port: Number(form.hls_port || 8888),
        playback_mode: form.playback_mode,
        is_active: form.is_active,
        notes: form.notes.trim() || null,
      };
      if (editing) {
        await apiFetch(`/api/cameras/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setNotice(`Đã cập nhật camera "${payload.name}".`);
      } else {
        await apiFetch('/api/cameras', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setNotice(`Đã thêm camera "${payload.name}". Nhấn "Tải mediamtx.yml" hoặc "Đồng bộ MediaMTX" để phát ngay.`);
      }
      setModalOpen(false);
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(cam: BoothCamera) {
    if (!confirm(`Xoá camera "${cam.name}" (${cam.booth_name})?`)) return;
    setError('');
    setNotice('');
    try {
      await apiFetch(`/api/cameras/${cam.id}`, { method: 'DELETE' });
      setNotice('Đã xoá camera.');
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleExportMediaMtx() {
    setError('');
    setNotice('');
    try {
      const res = await apiFetch<{ filename: string; yaml: string; camera_count: number }>(
        '/api/cameras/mediamtx-config'
      );
      const blob = new Blob([res.yaml], { type: 'text/yaml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.filename || 'mediamtx.yml';
      a.click();
      URL.revokeObjectURL(url);
      setNotice(`Đã tải file mediamtx.yml (${res.camera_count} camera). Đặt file này cạnh mediamtx.exe trên máy chủ ở nhà.`);
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleSyncMediaMtx() {
    setSyncing(true);
    setError('');
    setNotice('');
    try {
      const res = await apiFetch<{ message: string }>('/api/cameras/sync-mediamtx', {
        method: 'POST',
      });
      setNotice(res.message);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSyncing(false);
    }
  }

  const gridClass =
    gridCols === 1
      ? 'grid-cols-1'
      : gridCols === 3
      ? 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3'
      : 'grid-cols-1 lg:grid-cols-2';

  return (
    <div className="space-y-5 pb-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-stone-900">
            {user.role === 'admin'
              ? 'Giám sát Camera IP (MediaMTX)'
              : `Camera trực tiếp — ${user.booth_name || 'Quầy của tôi'}`}
          </h1>
          <p className="text-sm text-stone-500">
            Theo dõi trực tiếp các điểm bán qua <strong>MediaMTX (WebRTC)</strong> trên mạng nội bộ
            Tailscale — lưu trữ video tại thẻ nhớ camera.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {user.role === 'admin' && (
            <>
              <button
                onClick={handleExportMediaMtx}
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-bold text-stone-700 hover:bg-stone-100 cursor-pointer"
                title="Xuất file cấu hình mediamtx.yml cho máy chủ ở nhà"
              >
                <Download className="h-3.5 w-3.5 text-amber-600" /> Tải mediamtx.yml
              </button>
              <button
                onClick={handleSyncMediaMtx}
                disabled={syncing}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
                title="Đẩy cấu hình camera trực tiếp vào MediaMTX Control API (cổng 9997)"
              >
                <Server className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? 'Đang đồng bộ...' : 'Đồng bộ MediaMTX'}
              </button>
              <button
                onClick={openCreate}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-red-700 cursor-pointer"
              >
                <Plus className="h-4 w-4" /> Thêm Camera
              </button>
            </>
          )}
        </div>
      </div>

      {/* Filter & Grid Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-stone-200 bg-white px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          {user.role === 'admin' && (
            <select
              value={filterBoothId}
              onChange={(e) => setFilterBoothId(e.target.value)}
              className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-800"
            >
              <option value="">Tất cả điểm bán ({cameras.length} camera)</option>
              {booths.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          )}
          <div className="inline-flex items-center gap-1.5 rounded-xl bg-stone-50 border border-stone-200 px-2.5 py-1.5 text-[11px] font-medium text-stone-600">
            <HardDrive className="h-3.5 w-3.5 text-amber-600" />
            Lưu trữ: Thẻ nhớ tại camera (on-demand stream)
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="hidden sm:inline text-xs font-semibold text-stone-500 mr-1">
            <LayoutGrid className="inline h-3.5 w-3.5 mr-1" />
            Bố cục:
          </span>
          {([1, 2, 3] as const).map((cols) => (
            <button
              key={cols}
              type="button"
              onClick={() => setGridCols(cols)}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold border transition cursor-pointer ${
                gridCols === cols
                  ? 'border-stone-900 bg-stone-900 text-white'
                  : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-100'
              }`}
            >
              {cols} cột
            </button>
          ))}
          <button
            type="button"
            onClick={loadAll}
            className="ml-1 rounded-lg border border-stone-200 p-1.5 text-stone-600 hover:bg-stone-100 cursor-pointer"
            title="Làm mới danh sách"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-medium text-red-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-medium text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {notice}
        </div>
      )}

      {/* Camera Grid */}
      {loading ? (
        <div className="rounded-2xl border border-stone-200 bg-white py-14 text-center text-sm text-stone-400">
          Đang tải danh sách camera...
        </div>
      ) : cameras.length === 0 ? (
        <div className="rounded-2xl border border-stone-200 bg-white py-14 px-6 text-center">
          <Video className="mx-auto h-10 w-10 text-stone-300 mb-3" />
          <div className="font-bold text-stone-800">Chưa có camera nào được gắn</div>
          <p className="mt-1 text-xs text-stone-500 max-w-md mx-auto">
            {user.role === 'admin'
              ? 'Bấm "Thêm Camera" để khai báo đường dẫn RTSP & stream path MediaMTX cho từng điểm bán.'
              : 'Liên hệ Admin để thêm camera cho quầy của bạn.'}
          </p>
        </div>
      ) : (
        <div className={`grid gap-5 ${gridClass}`}>
          {cameras.map((cam) => (
            <div
              key={cam.id}
              className={`overflow-hidden rounded-2xl border bg-white shadow-2xs flex flex-col ${
                cam.is_active ? 'border-stone-200' : 'border-stone-200 opacity-65'
              }`}
            >
              {/* Player */}
              {cam.is_active ? (
                <CameraPlayer camera={cam} />
              ) : (
                <div className="aspect-video w-full bg-stone-900 flex flex-col items-center justify-center text-stone-400 text-xs">
                  <Video className="h-8 w-8 mb-1 opacity-40" />
                  Camera đang tạm tắt
                </div>
              )}

              {/* Card Footer */}
              <div className="p-4 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="font-extrabold text-sm text-stone-900 truncate">{cam.name}</h3>
                    <span className="rounded-md bg-stone-100 px-1.5 py-0.5 text-[10px] font-mono font-bold text-stone-600">
                      /{cam.stream_path}
                    </span>
                    <span className="rounded-md bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                      {cam.playback_mode}
                    </span>
                  </div>
                  <div className="mt-1 text-xs font-semibold text-stone-600">{cam.booth_name}</div>
                  {cam.notes && <div className="mt-0.5 text-[11px] text-stone-400">{cam.notes}</div>}
                </div>

                {user.role === 'admin' && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => openEdit(cam)}
                      className="rounded-lg border border-stone-200 p-1.5 text-stone-500 hover:bg-stone-100 hover:text-stone-900 cursor-pointer"
                      title="Cấu hình camera"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => handleDelete(cam)}
                      className="rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-600 hover:bg-red-100 cursor-pointer"
                      title="Xoá camera"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Admin Add / Edit Camera Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 overflow-y-auto">
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl my-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-stone-900">
                {editing ? 'Cấu hình Camera IP' : 'Thêm Camera IP cho Điểm bán'}
              </h3>
              <button
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-stone-400 hover:bg-stone-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Điểm bán (Quầy hàng)
                  </label>
                  <select
                    required
                    value={form.booth_id}
                    onChange={(e) => setForm({ ...form, booth_id: e.target.value })}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm font-semibold"
                  >
                    <option value="">-- Chọn quầy --</option>
                    {booths.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Tên hiển thị camera
                  </label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="VD: Cam thu ngân Quầy 1"
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    MediaMTX Stream Path (không dấu)
                  </label>
                  <input
                    required
                    value={form.stream_path}
                    onChange={(e) => setForm({ ...form, stream_path: e.target.value })}
                    placeholder="vd: quay1-cam1"
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Chế độ phát trên trình duyệt
                  </label>
                  <select
                    value={form.playback_mode}
                    onChange={(e) =>
                      setForm({ ...form, playback_mode: e.target.value as CameraPlaybackMode })
                    }
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  >
                    <option value="whep">WebRTC WHEP (Khuyên dùng — Trễ &lt;0.5s)</option>
                    <option value="iframe">MediaMTX Player nhúng (Iframe :8889)</option>
                    <option value="hls">HLS (:8888 — Dự phòng Safari/iOS)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  Link RTSP của Camera (chỉ Admin thấy, dùng để xuất mediamtx.yml / đồng bộ)
                </label>
                <input
                  value={form.rtsp_url}
                  onChange={(e) => setForm({ ...form, rtsp_url: e.target.value })}
                  placeholder="rtsp://admin:matkhau@192.168.1.50:554/stream2"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs font-mono"
                />
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {RTSP_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.label}
                      type="button"
                      onClick={() => setForm({ ...form, rtsp_url: tpl.url })}
                      className="rounded-md border border-stone-200 bg-stone-50 px-2 py-0.5 text-[10px] font-semibold text-stone-600 hover:bg-amber-50 hover:text-amber-800 cursor-pointer"
                    >
                      Mẫu {tpl.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Host MediaMTX (để trống = tự nhận)
                  </label>
                  <input
                    value={form.mediamtx_host}
                    onChange={(e) => setForm({ ...form, mediamtx_host: e.target.value })}
                    placeholder="VD: 100.x.y.z (tự động)"
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Cổng WebRTC
                  </label>
                  <input
                    type="number"
                    value={form.webrtc_port}
                    onChange={(e) => setForm({ ...form, webrtc_port: e.target.value })}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Cổng HLS
                  </label>
                  <input
                    type="number"
                    value={form.hls_port}
                    onChange={(e) => setForm({ ...form, hls_port: e.target.value })}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">Ghi chú</label>
                <input
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="VD: Lưu thẻ nhớ 128GB, góc quay quầy thu ngân..."
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-stone-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                />
                Bật hiển thị camera này
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-stone-300 px-4 py-2 text-xs font-bold cursor-pointer"
                >
                  Huỷ
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Đang lưu...' : editing ? 'Lưu thay đổi' : 'Thêm camera'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
