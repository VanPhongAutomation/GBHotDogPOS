import { useEffect, useState } from 'react';
import { Image as ImageIcon, Pencil, Plus, Trash2, X } from 'lucide-react';
import { Ingredient, MenuItem } from '../types';
import { apiFetch, formatVND } from '../api';

interface RecipeDraft {
  ingredient_id: number;
  quantity_required: string;
}

export default function MenuPage() {
  const [items, setItems] = useState<MenuItem[]>([]);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MenuItem | null>(null);

  const [name, setName] = useState('');
  const [price, setPrice] = useState('35000');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Hotdog');
  const [isAvailable, setIsAvailable] = useState(true);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [recipes, setRecipes] = useState<RecipeDraft[]>([]);
  const [saving, setSaving] = useState(false);

  async function loadAll() {
    try {
      const [mRes, iRes] = await Promise.all([
        apiFetch<{ items: MenuItem[] }>('/api/menu'),
        apiFetch<{ ingredients: Ingredient[] }>('/api/inventory/ingredients'),
      ]);
      setItems(mRes.items);
      setIngredients(iRes.ingredients);
    } catch (err: any) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  function openCreate() {
    setEditing(null);
    setName('');
    setPrice('35000');
    setDescription('');
    setCategory('Hotdog');
    setIsAvailable(true);
    setImageFile(null);
    setPreviewUrl(null);
    setRecipes([]);
    setModalOpen(true);
  }

  function openEdit(m: MenuItem) {
    setEditing(m);
    setName(m.name);
    setPrice(String(m.price));
    setDescription(m.description || '');
    setCategory(m.category || 'Hotdog');
    setIsAvailable(m.is_available);
    setImageFile(null);
    setPreviewUrl(m.image_url);
    setRecipes(
      m.recipes.map((r) => ({
        ingredient_id: r.ingredient_id,
        quantity_required: String(r.quantity_required),
      }))
    );
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const fd = new FormData();
      fd.append('name', name);
      fd.append('price', price);
      fd.append('description', description);
      fd.append('category', category);
      fd.append('is_available', String(isAvailable));
      if (imageFile) {
        fd.append('image', imageFile);
      }
      const cleanRecipes = recipes
        .filter((r) => r.ingredient_id > 0 && Number(r.quantity_required) > 0)
        .map((r) => ({
          ingredient_id: r.ingredient_id,
          quantity_required: Number(r.quantity_required),
        }));
      fd.append('recipes', JSON.stringify(cleanRecipes));

      if (editing) {
        await apiFetch(`/api/menu/${editing.id}`, { method: 'PUT', body: fd });
      } else {
        await apiFetch('/api/menu', { method: 'POST', body: fd });
      }
      setModalOpen(false);
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(m: MenuItem) {
    if (!confirm(`Gỡ món "${m.name}" khỏi menu?`)) return;
    try {
      await apiFetch(`/api/menu/${m.id}`, { method: 'DELETE' });
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-stone-900">Quản lý Menu & Giá bán</h1>
          <p className="text-sm text-stone-500">
            Thêm, bớt món ăn, tải hình ảnh, định giá bán và thiết lập định lượng nguyên liệu trừ kho
            tự động.
          </p>
        </div>
        <button
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-red-700 cursor-pointer"
        >
          <Plus className="h-4 w-4" /> Thêm món mới
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {items.map((m) => (
          <div
            key={m.id}
            className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xs flex flex-col"
          >
            <div className="relative aspect-16/10 bg-stone-100">
              {m.image_url ? (
                <img src={m.image_url} alt={m.name} className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full items-center justify-center text-stone-400">
                  <ImageIcon className="h-10 w-10" />
                </div>
              )}
              <div className="absolute top-3 right-3 rounded-full bg-stone-900/85 px-3 py-1 text-sm font-extrabold text-amber-400 tabular-nums">
                {formatVND(m.price)}
              </div>
              {!m.is_available && (
                <div className="absolute top-3 left-3 rounded-full bg-red-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                  Tạm ngưng bán
                </div>
              )}
            </div>

            <div className="flex flex-1 flex-col p-4">
              <h3 className="text-base font-extrabold text-stone-900">{m.name}</h3>
              {m.description && (
                <p className="mt-1 text-xs text-stone-500 line-clamp-2">{m.description}</p>
              )}

              {m.recipes.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1">
                  {m.recipes.map((r) => (
                    <span
                      key={r.ingredient_id}
                      className="rounded-md bg-stone-100 px-2 py-0.5 text-[10px] font-medium text-stone-600"
                    >
                      {r.ingredient_name}: {r.quantity_required} {r.unit}
                    </span>
                  ))}
                </div>
              )}

              <div className="mt-auto pt-4 flex items-center justify-end gap-2 border-t border-stone-100 mt-4">
                <button
                  onClick={() => openEdit(m)}
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-bold text-stone-700 hover:bg-stone-100 cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" /> Sửa
                </button>
                <button
                  onClick={() => handleDelete(m)}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Xoá
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl my-8">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-stone-900">
                {editing ? 'Chỉnh sửa món' : 'Thêm món mới vào Menu'}
              </h3>
              <button
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-stone-400 hover:bg-stone-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-stone-600 mb-1">Tên món</label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="VD: Korean Spicy Hotdog"
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Giá bán (VNĐ)
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    step={1000}
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm font-bold tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">Mô tả</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Hình ảnh món
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      setImageFile(f);
                      if (f) setPreviewUrl(URL.createObjectURL(f));
                    }}
                    className="block w-full text-xs text-stone-500 file:mr-2 file:rounded-lg file:border-0 file:bg-amber-50 file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-amber-800 hover:file:bg-amber-100"
                  />
                </div>
                <div className="flex items-center gap-3">
                  {previewUrl && (
                    <img
                      src={previewUrl}
                      alt="Preview"
                      className="h-14 w-14 rounded-xl object-cover border border-stone-200"
                    />
                  )}
                  <label className="flex items-center gap-2 text-xs font-semibold text-stone-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isAvailable}
                      onChange={(e) => setIsAvailable(e.target.checked)}
                    />
                    Đang mở bán trên POS
                  </label>
                </div>
              </div>

              {/* Recipe BOM */}
              <div className="rounded-xl border border-stone-200 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-stone-700">
                    Định lượng nguyên liệu (tự động trừ kho quầy khi bán)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setRecipes([
                        ...recipes,
                        { ingredient_id: ingredients[0]?.id || 0, quantity_required: '1' },
                      ])
                    }
                    className="text-xs font-bold text-red-600 hover:underline cursor-pointer"
                  >
                    + Thêm nguyên liệu
                  </button>
                </div>
                <div className="max-h-40 overflow-y-auto space-y-2">
                  {recipes.map((r, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <select
                        value={r.ingredient_id}
                        onChange={(e) => {
                          const next = [...recipes];
                          next[idx].ingredient_id = Number(e.target.value);
                          setRecipes(next);
                        }}
                        className="flex-1 rounded-lg border border-stone-300 px-2 py-1.5 text-xs"
                      >
                        {ingredients.map((i) => (
                          <option key={i.id} value={i.id}>
                            {i.name} ({i.unit})
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        step="any"
                        min="0.1"
                        value={r.quantity_required}
                        onChange={(e) => {
                          const next = [...recipes];
                          next[idx].quantity_required = e.target.value;
                          setRecipes(next);
                        }}
                        className="w-20 rounded-lg border border-stone-300 px-2 py-1.5 text-xs tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => setRecipes(recipes.filter((_, i) => i !== idx))}
                        className="p-1 text-stone-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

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
                  {saving ? 'Đang lưu...' : editing ? 'Lưu thay đổi' : 'Thêm món'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
