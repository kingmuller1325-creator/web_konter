import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../../services/api';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { TableSkeleton } from '../../components/ui/Skeleton';
import { formatCurrency } from '../../utils/format';
import { Category, PaginatedResponse, Product } from '../../types';
import toast from 'react-hot-toast';

export function ProductsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [status, setStatus] = useState<'all' | 'active' | 'inactive'>('all');
  const [page, setPage] = useState(1);
  const limit = 20;

  const { data: categoriesRes } = useQuery({
    queryKey: ['categories', 'all'],
    queryFn: async () => {
      const res = await api.get<PaginatedResponse<Category>>('/categories?limit=100');
      return (res.data as any)?.data || [];
    },
  });
  const categories: Category[] = categoriesRes || [];

  const { data, isLoading } = useQuery({
    queryKey: ['products', { page, search, categoryId, status }],
    queryFn: async () => {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', String(limit));
      if (search) params.set('search', search);
      if (categoryId) params.set('categoryId', categoryId);
      if (status === 'active') params.set('isActive', 'true');
      if (status === 'inactive') params.set('isActive', 'false');
      const res = await api.get<any>(`/products?${params.toString()}`);
      return res.data as { data: Product[]; total: number };
    },
  });

  const products = data?.data || [];
  const total = data?.total || 0;
  const totalPages = Math.max(1, Math.ceil(total / limit));

  const toggleMutation = useMutation({
    mutationFn: async (product: Product) => {
      if (product.isActive) {
        return api.delete(`/products/${product.id}`);
      }
      return api.put(`/products/${product.id}`, { isActive: true });
    },
    onSuccess: (res, product) => {
      if (res.success) {
        toast.success(product.isActive ? 'Produk dinonaktifkan' : 'Produk diaktifkan');
        queryClient.invalidateQueries({ queryKey: ['products'] });
      } else {
        toast.error(res.error?.message || 'Gagal mengubah status produk');
      }
    },
    onError: (e: any) => toast.error(e?.message || 'Gagal mengubah status produk'),
  });

  const applySearch = () => { setPage(1); setSearch(searchInput.trim()); };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Produk</h1>
          <p className="text-gray-600 mt-1">Kelola daftar produk</p>
        </div>
        <Link to="/products/new" className="btn-primary">Tambah Produk</Link>
      </div>

      <Card className="p-4">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="flex-1 flex gap-2">
            <Input placeholder="Cari nama / SKU / barcode..." value={searchInput} onChange={(e) => setSearchInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && applySearch()} />
            <Button variant="secondary" onClick={applySearch}>Cari</Button>
          </div>
          <select className="input md:w-52" value={categoryId} onChange={(e) => { setCategoryId(e.target.value); setPage(1); }}>
            <option value="">Semua Kategori</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select className="input md:w-40" value={status} onChange={(e) => { setStatus(e.target.value as any); setPage(1); }}>
            <option value="all">Semua Status</option>
            <option value="active">Aktif</option>
            <option value="inactive">Nonaktif</option>
          </select>
        </div>
      </Card>

      <Card>
        <div className="card-header flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900">Daftar Produk</h2>
          <span className="text-sm text-gray-500">{total} produk</span>
        </div>
        <div className="card-body p-0">
          {isLoading ? (
            <TableSkeleton rows={6} columns={7} />
          ) : products.length > 0 ? (
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>SKU</th>
                    <th>Nama</th>
                    <th>Kategori</th>
                    <th>Harga Jual</th>
                    <th>Stok</th>
                    <th>Status</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map((product: any) => (
                    <tr key={product.id}>
                      <td className="font-medium">{product.sku}</td>
                      <td>
                        <div className="font-medium text-gray-900">{product.name}</div>
                        {product.isDigital && <span className="text-xs text-primary-600">Digital</span>}
                      </td>
                      <td>{product.category?.name || '-'}</td>
                      <td>{formatCurrency(Number(product.sellPrice))}</td>
                      <td>{product.isDigital ? '-' : Number(product.stockQty)}</td>
                      <td>
                        <span className={`badge ${product.isActive ? 'badge-success' : 'badge-gray'}`}>
                          {product.isActive ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td>
                        <div className="flex gap-2">
                          <Button size="sm" variant="secondary" onClick={() => navigate(`/products/${product.id}/edit`)}>Edit</Button>
                          <Button size="sm" variant={product.isActive ? 'danger' : 'primary'} onClick={() => toggleMutation.mutate(product)} loading={toggleMutation.isPending}>
                            {product.isActive ? 'Nonaktifkan' : 'Aktifkan'}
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
              <p className="empty-state-title">Belum ada produk</p>
              <p className="empty-state-description">Tambahkan produk pertama Anda</p>
              <Link to="/products/new" className="btn-primary mt-2">Tambah Produk</Link>
            </div>
          )}
        </div>
        {totalPages > 1 && (
          <div className="p-4 border-t border-gray-200 flex items-center justify-between text-sm">
            <span className="text-gray-500">Halaman {page} dari {totalPages}</span>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Sebelumnya</Button>
              <Button size="sm" variant="secondary" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Berikutnya</Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
