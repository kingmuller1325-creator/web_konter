import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { TableSkeleton } from '../../components/ui/Skeleton';
import { Category, PaginatedResponse } from '../../types';
import toast from 'react-hot-toast';

function slugify(name: string) {
  return name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

export function CategoriesPage() {
  const queryClient = useQueryClient();
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [name, setName] = useState('');
  const [sortOrder, setSortOrder] = useState('0');

  const { data, isLoading } = useQuery<Category[]>({
    queryKey: ['categories'],
    queryFn: async () => {
      const res = await api.get<PaginatedResponse<Category>>('/categories?limit=100');
      return (res.data as any)?.data || [];
    },
  });
  const categories = data || [];

  const openCreate = () => { setEditing(null); setName(''); setSortOrder(String(categories.length)); setShowModal(true); };
  const openEdit = (cat: Category) => { setEditing(cat); setName(cat.name); setSortOrder(String(cat.sortOrder ?? 0)); setShowModal(true); };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload: any = { name: name.trim(), sortOrder: Number(sortOrder || 0) };
      if (!payload.name) throw new Error('Nama kategori wajib diisi');
      return editing ? api.put(`/categories/${editing.id}`, payload) : api.post('/categories', payload);
    },
    onSuccess: (res) => {
      if (res.success) {
        toast.success(editing ? 'Kategori diperbarui' : 'Kategori ditambahkan');
        setShowModal(false);
        queryClient.invalidateQueries({ queryKey: ['categories'] });
      } else {
        toast.error(res.error?.message || 'Gagal menyimpan kategori');
      }
    },
    onError: (e: any) => toast.error(e?.message || 'Gagal menyimpan kategori'),
  });

  const toggleMutation = useMutation({
    mutationFn: async (cat: Category) => {
      if (cat.isActive) {
        // no dedicated deactivate endpoint; use update
        return api.put(`/categories/${cat.id}`, { isActive: false });
      }
      return api.put(`/categories/${cat.id}`, { isActive: true });
    },
    onSuccess: (res, cat) => {
      if (res.success) {
        toast.success(cat.isActive ? 'Kategori dinonaktifkan' : 'Kategori diaktifkan');
        queryClient.invalidateQueries({ queryKey: ['categories'] });
      } else {
        toast.error(res.error?.message || 'Gagal mengubah status kategori');
      }
    },
    onError: (e: any) => toast.error(e?.message || 'Gagal mengubah status kategori'),
  });

  const previewSlug = useMemo(() => slugify(name), [name]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Kategori</h1>
          <p className="text-gray-600 mt-1">Kelola kategori produk</p>
        </div>
        <Button onClick={openCreate}>Tambah Kategori</Button>
      </div>

      <Card>
        <div className="card-header">
          <h2 className="text-lg font-semibold text-gray-900">Daftar Kategori</h2>
        </div>
        <div className="card-body p-0">
          {isLoading ? (
            <TableSkeleton rows={5} columns={5} />
          ) : categories.length > 0 ? (
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>Nama</th>
                    <th>Slug</th>
                    <th>Urutan</th>
                    <th>Status</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {categories.map((category: any) => (
                    <tr key={category.id}>
                      <td className="font-medium">{category.name}</td>
                      <td className="text-gray-500">{category.slug}</td>
                      <td>{category.sortOrder}</td>
                      <td>
                        <span className={`badge ${category.isActive ? 'badge-success' : 'badge-gray'}`}>
                          {category.isActive ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td>
                        <div className="flex gap-2">
                          <Button size="sm" variant="secondary" onClick={() => openEdit(category)}>Edit</Button>
                          <Button size="sm" variant={category.isActive ? 'danger' : 'primary'} onClick={() => toggleMutation.mutate(category)}>
                            {category.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-state h-48">
              <p className="empty-state-title">Belum ada kategori</p>
              <p className="empty-state-description">Tambahkan kategori pertama Anda</p>
              <Button className="mt-2" onClick={openCreate}>Tambah Kategori</Button>
            </div>
          )}
        </div>
      </Card>

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title={editing ? 'Edit Kategori' : 'Tambah Kategori'} size="sm">
        <div className="space-y-4">
          <div>
            <label className="label">Nama Kategori *</label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Contoh: Aksesoris HP" />
            <p className="text-xs text-gray-500 mt-1">Slug: {previewSlug || '-'}</p>
          </div>
          <div>
            <label className="label">Urutan</label>
            <Input type="number" min={0} value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <Button className="flex-1" onClick={() => saveMutation.mutate()} loading={saveMutation.isPending} disabled={!name.trim()}>
              {editing ? 'Simpan' : 'Tambah'}
            </Button>
            <Button variant="secondary" onClick={() => setShowModal(false)}>Batal</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
