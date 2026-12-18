import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { TableSkeleton } from '../../components/ui/Skeleton';
import { useAuthStore } from '../../stores/authStore';
import { formatCurrency } from '../../utils/format';
import { Product, StockMovement } from '../../types';
import toast from 'react-hot-toast';

interface InventorySummary {
  totalProducts: number;
  lowStockProducts: number;
  outOfStockProducts: number;
  totalStockQty: number;
  totalStockValue: number;
}

const emptySummary: InventorySummary = {
  totalProducts: 0,
  lowStockProducts: 0,
  outOfStockProducts: 0,
  totalStockQty: 0,
  totalStockValue: 0,
};

type MovementType = 'IN' | 'OUT' | 'ADJUSTMENT';

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '-' : date.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
}

function movementLabel(type: MovementType) {
  if (type === 'IN') return 'Stok Masuk';
  if (type === 'OUT') return 'Stok Keluar';
  return 'Penyesuaian';
}

export function InventoryPage() {
  const queryClient = useQueryClient();
  const isAdmin = useAuthStore((state) => state.user?.role === 'ADMIN');
  const [productSearch, setProductSearch] = useState('');
  const [productSearchInput, setProductSearchInput] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [productPage, setProductPage] = useState(1);
  const [typeFilter, setTypeFilter] = useState('');
  const [productFilter, setProductFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [movementPage, setMovementPage] = useState(1);
  const [modal, setModal] = useState<'in' | 'adjust' | null>(null);
  const [formProductId, setFormProductId] = useState('');
  const [formQty, setFormQty] = useState('');
  const [formReference, setFormReference] = useState('');
  const [formNote, setFormNote] = useState('');

  const limit = 20;

  const { data: summary, isLoading: loadingSummary } = useQuery({
    queryKey: ['inventory', 'summary'],
    queryFn: async () => {
      const res = await api.get('/inventory/summary');
      return (res.data as InventorySummary) || emptySummary;
    },
  });

  const { data: productData, isLoading: loadingProducts } = useQuery({
    queryKey: ['inventory', 'products', { productPage, productSearch, lowStockOnly }],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(productPage), limit: String(limit) });
      if (productSearch) params.set('search', productSearch);
      if (lowStockOnly) params.set('lowStock', 'true');
      const res = await api.get<any>(`/products?${params.toString()}`);
      return res.data as { data: Product[]; total: number };
    },
  });

  const { data: allProducts } = useQuery({
    queryKey: ['products', 'all'],
    queryFn: async () => {
      const res = await api.get<any>('/products?limit=100');
      return (res.data as any)?.data || [];
    },
    enabled: isAdmin,
  });
  const productOptions: Product[] = allProducts || [];

  const { data: movementData, isLoading: loadingMovements } = useQuery({
    queryKey: ['inventory', 'movements', { movementPage, typeFilter, productFilter, startDate, endDate }],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(movementPage), limit: String(limit) });
      if (typeFilter) params.set('type', typeFilter);
      if (productFilter) params.set('productId', productFilter);
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', `${endDate}T23:59:59`);
      const res = await api.get<any>(`/inventory/movements?${params.toString()}`);
      return res.data as { data: StockMovement[]; total: number };
    },
  });

  const products = productData?.data || [];
  const productTotal = productData?.total || 0;
  const productPages = Math.max(1, Math.ceil(productTotal / limit));
  const movements = movementData?.data || [];
  const movementTotal = movementData?.total || 0;
  const movementPages = Math.max(1, Math.ceil(movementTotal / limit));
  const summaryData = summary || emptySummary;

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ['inventory'] });
    queryClient.invalidateQueries({ queryKey: ['products'] });
  };

  const openModal = (mode: 'in' | 'adjust', productId = '') => {
    setModal(mode);
    setFormProductId(productId);
    setFormQty('');
    setFormReference('');
    setFormNote('');
  };

  const stockMutation = useMutation({
    mutationFn: async () => {
      const qty = Number(formQty);
      if (!formProductId) throw new Error('Produk wajib dipilih');
      if (!Number.isFinite(qty) || qty === 0) throw new Error('Jumlah harus berupa angka bukan nol');
      if (modal === 'in') {
        if (qty < 1) throw new Error('Jumlah stok masuk minimal 1');
        return api.post('/inventory/stock-in', {
          productId: formProductId,
          qty,
          referenceId: formReference.trim() || undefined,
          note: formNote.trim() || undefined,
        });
      }
      return api.post('/inventory/adjust', {
        productId: formProductId,
        qty,
        note: formNote.trim() || 'Penyesuaian stok',
      });
    },
    onSuccess: (res) => {
      if (res.success) {
        toast.success(modal === 'in' ? 'Stok masuk berhasil dicatat' : 'Stok berhasil disesuaikan');
        setModal(null);
        refreshAll();
      } else {
        toast.error(res.error?.message || 'Gagal menyimpan perubahan stok');
      }
    },
    onError: (e: any) => toast.error(e?.message || 'Gagal menyimpan perubahan stok'),
  });

  const reconcileMutation = useMutation({
    mutationFn: () => api.post('/inventory/reconcile'),
    onSuccess: (res) => {
      if (res.success) {
        toast.success(`${(res.data as any)?.correctedProducts || 0} produk berhasil direkonsiliasi`);
        refreshAll();
      } else {
        toast.error(res.error?.message || 'Gagal merekonsiliasi stok');
      }
    },
    onError: (e: any) => toast.error(e?.message || 'Gagal merekonsiliasi stok'),
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Inventori</h1>
          <p className="text-gray-600 mt-1">Kelola stok dan pergerakan barang</p>
        </div>
        {isAdmin && (
          <div className="flex gap-2 flex-wrap">
            <Button variant="success" onClick={() => openModal('in')}>Tambah Stok</Button>
            <Button variant="secondary" onClick={() => openModal('adjust')}>Sesuaikan Stok</Button>
            <Button variant="outline" onClick={() => { if (confirm('Rekonsiliasi stok dari riwayat pergerakan? Stok produk akan disesuaikan dengan total pergerakan yang tercatat.')) reconcileMutation.mutate(); }} loading={reconcileMutation.isPending}>Rekonsiliasi</Button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <Card className="p-5"><p className="text-sm text-gray-600">Total Produk</p><p className="text-2xl font-bold mt-1">{loadingSummary ? '-' : summaryData.totalProducts}</p></Card>
        <Card className="p-5"><p className="text-sm text-gray-600">Stok Rendah</p><p className="text-2xl font-bold text-warning-600 mt-1">{loadingSummary ? '-' : summaryData.lowStockProducts}</p></Card>
        <Card className="p-5"><p className="text-sm text-gray-600">Stok Habis</p><p className="text-2xl font-bold text-danger-600 mt-1">{loadingSummary ? '-' : summaryData.outOfStockProducts}</p></Card>
        <Card className="p-5"><p className="text-sm text-gray-600">Total Unit</p><p className="text-2xl font-bold mt-1">{loadingSummary ? '-' : summaryData.totalStockQty}</p></Card>
        <Card className="p-5"><p className="text-sm text-gray-600">Nilai Stok</p><p className="text-2xl font-bold text-primary-600 mt-1">{loadingSummary ? '-' : formatCurrency(summaryData.totalStockValue)}</p></Card>
      </div>

      <Card>
        <div className="card-header flex items-center justify-between gap-3 flex-wrap">
          <h2 className="text-lg font-semibold text-gray-900">Stok Produk</h2>
          <div className="flex gap-2 flex-wrap">
            <div className="flex gap-2">
              <Input placeholder="Cari produk..." value={productSearchInput} onChange={(e) => setProductSearchInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (setProductPage(1), setProductSearch(productSearchInput.trim()))} />
              <Button variant="secondary" onClick={() => { setProductPage(1); setProductSearch(productSearchInput.trim()); }}>Cari</Button>
            </div>
            <label className="flex items-center gap-2 text-sm text-gray-600">
              <input type="checkbox" className="h-4 w-4" checked={lowStockOnly} onChange={(e) => { setLowStockOnly(e.target.checked); setProductPage(1); }} />
              Stok rendah saja
            </label>
          </div>
        </div>
        <div className="card-body p-0">
          {loadingProducts ? <TableSkeleton rows={5} columns={7} /> : products.length > 0 ? (
            <div className="table-container">
              <table className="table">
                <thead><tr><th>SKU</th><th>Nama</th><th>Kategori</th><th>Stok</th><th>Minimum</th><th>Status</th><th>Aksi</th></tr></thead>
                <tbody>
                  {products.map((product) => {
                    const isOut = Number(product.stockQty) === 0;
                    const isLow = !isOut && Number(product.stockQty) <= Number(product.minStock || 0);
                    return (
                      <tr key={product.id}>
                        <td className="font-medium">{product.sku}</td>
                        <td className="font-medium text-gray-900">{product.name}</td>
                        <td>{product.category?.name || '-'}</td>
                        <td className="font-semibold">{product.isDigital ? '-' : Number(product.stockQty)}</td>
                        <td>{product.isDigital ? '-' : Number(product.minStock)}</td>
                        <td>
                          <span className={`badge ${isOut ? 'badge-danger' : isLow ? 'badge-warning' : 'badge-success'}`}>
                            {product.isDigital ? 'Digital' : isOut ? 'Habis' : isLow ? 'Rendah' : 'Aman'}
                          </span>
                        </td>
                        <td>
                          {isAdmin && !product.isDigital ? (
                            <div className="flex gap-2">
                              <Button size="sm" variant="secondary" onClick={() => openModal('in', product.id)}>Tambah</Button>
                              <Button size="sm" variant="ghost" onClick={() => openModal('adjust', product.id)}>Sesuaikan</Button>
                            </div>
                          ) : '-'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-state h-40"><p className="empty-state-title">Belum ada produk</p><p className="empty-state-description">Tambahkan produk untuk mengelola stok.</p></div>
          )}
        </div>
        {productPages > 1 && (
          <div className="p-4 border-t border-gray-200 flex items-center justify-between text-sm">
            <span className="text-gray-500">Halaman {productPage} dari {productPages}</span>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" disabled={productPage <= 1} onClick={() => setProductPage((p) => p - 1)}>Sebelumnya</Button>
              <Button size="sm" variant="secondary" disabled={productPage >= productPages} onClick={() => setProductPage((p) => p + 1)}>Berikutnya</Button>
            </div>
          </div>
        )}
      </Card>

      <Card>
        <div className="card-header flex items-center justify-between gap-3 flex-wrap">
          <h2 className="text-lg font-semibold text-gray-900">Pergerakan Stok</h2>
          <div className="flex gap-2 flex-wrap">
            <select className="input md:w-52" value={productFilter} onChange={(e) => { setProductFilter(e.target.value); setMovementPage(1); }}>
              <option value="">Semua Produk</option>
              {productOptions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <select className="input md:w-44" value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); setMovementPage(1); }}>
              <option value="">Semua Tipe</option>
              <option value="IN">Stok Masuk</option>
              <option value="OUT">Stok Keluar</option>
              <option value="ADJUSTMENT">Penyesuaian</option>
            </select>
            <Input type="date" value={startDate} onChange={(e) => { setStartDate(e.target.value); setMovementPage(1); }} />
            <Input type="date" value={endDate} onChange={(e) => { setEndDate(e.target.value); setMovementPage(1); }} />
          </div>
        </div>
        <div className="card-body p-0">
          {loadingMovements ? <TableSkeleton rows={5} columns={7} /> : movements.length > 0 ? (
            <div className="table-container">
              <table className="table">
                <thead><tr><th>Waktu</th><th>Produk</th><th>Tipe</th><th>Jumlah</th><th>Referensi</th><th>Catatan</th></tr></thead>
                <tbody>
                  {movements.map((movement) => (
                    <tr key={movement.id}>
                      <td className="whitespace-nowrap">{formatDate(movement.createdAt)}</td>
                      <td>{movement.product?.name || movement.productId}</td>
                      <td><span className={`badge ${movement.type === 'IN' ? 'badge-success' : movement.type === 'OUT' ? 'badge-danger' : 'badge-warning'}`}>{movementLabel(movement.type)}</span></td>
                      <td className="font-semibold">{movement.type === 'OUT' ? '-' : '+'}{Number(movement.qty)}</td>
                      <td>{movement.refId || '-'}</td>
                      <td>{movement.note || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-state h-40"><p className="empty-state-title">Belum ada pergerakan stok</p><p className="empty-state-description">Pergerakan stok akan muncul setelah stok ditambah atau disesuaikan.</p></div>
          )}
        </div>
        {movementPages > 1 && (
          <div className="p-4 border-t border-gray-200 flex items-center justify-between text-sm">
            <span className="text-gray-500">Halaman {movementPage} dari {movementPages}</span>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" disabled={movementPage <= 1} onClick={() => setMovementPage((p) => p - 1)}>Sebelumnya</Button>
              <Button size="sm" variant="secondary" disabled={movementPage >= movementPages} onClick={() => setMovementPage((p) => p + 1)}>Berikutnya</Button>
            </div>
          </div>
        )}
      </Card>

      <Modal isOpen={modal !== null} onClose={() => setModal(null)} title={modal === 'in' ? 'Tambah Stok' : 'Sesuaikan Stok'} size="sm">
        <div className="space-y-4">
          <div>
            <label className="label">Produk *</label>
            <select className="input" value={formProductId} onChange={(e) => setFormProductId(e.target.value)}>
              <option value="">Pilih produk...</option>
              {productOptions.filter((p) => !p.isDigital).map((p) => <option key={p.id} value={p.id}>{p.name} (stok {Number(p.stockQty)})</option>)}
            </select>
          </div>
          <div>
            <label className="label">{modal === 'in' ? 'Jumlah Stok Masuk *' : 'Penyesuaian Qty *'}</label>
            <Input type="number" value={formQty} onChange={(e) => setFormQty(e.target.value)} placeholder={modal === 'in' ? 'Contoh: 10' : 'Contoh: -2 atau 5'} helperText={modal === 'adjust' ? 'Gunakan angka negatif untuk mengurangi stok.' : undefined} />
          </div>
          {modal === 'in' && (
            <div>
              <label className="label">Nomor Referensi</label>
              <Input value={formReference} onChange={(e) => setFormReference(e.target.value)} placeholder="Contoh: PO-001" />
            </div>
          )}
          <div>
            <label className="label">Catatan</label>
            <Input value={formNote} onChange={(e) => setFormNote(e.target.value)} placeholder="Opsional" />
          </div>
          <div className="flex gap-2">
            <Button className="flex-1" onClick={() => stockMutation.mutate()} loading={stockMutation.isPending}>Simpan</Button>
            <Button variant="secondary" onClick={() => setModal(null)}>Batal</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
