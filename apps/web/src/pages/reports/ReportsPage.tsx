import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../services/api';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { TableSkeleton } from '../../components/ui/Skeleton';
import { useAuthStore } from '../../stores/authStore';
import { formatCurrency, formatDate, getMonthStartDate, getTodayDate, getDateDaysAgo } from '../../utils/format';
import { ProfitLossReport, ProductReport, SalesReport, StockReport } from '../../types';

type Tab = 'ringkasan' | 'produk' | 'stok' | 'laba-rugi';

const tabs: { id: Tab; label: string }[] = [
  { id: 'ringkasan', label: 'Penjualan' },
  { id: 'produk', label: 'Produk' },
  { id: 'stok', label: 'Stok' },
  { id: 'laba-rugi', label: 'Laba Rugi' },
];

function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const escape = (value: string | number) => `"${String(value ?? '').replace(/"/g, '""')}"`;
  const content = [headers, ...rows].map((row) => row.map(escape).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF' + content], { type: 'text/csv;charset=utf-8;' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function ReportsPage() {
  const user = useAuthStore((state) => state.user);
  const isAdmin = user?.role === 'ADMIN';
  const [startDate, setStartDate] = useState(getMonthStartDate());
  const [endDate, setEndDate] = useState(getTodayDate());
  const [activeTab, setActiveTab] = useState<Tab>('ringkasan');

  const range = `startDate=${startDate}&endDate=${endDate}`;
  const enabled = isAdmin && !!startDate && !!endDate;

  const { data: sales, isLoading: loadingSales, isError: errorSales } = useQuery<SalesReport>({
    queryKey: ['reports', 'sales', startDate, endDate],
    queryFn: async () => {
      const res = await api.get(`/reports/sales?${range}`);
      return res.data as SalesReport;
    },
    enabled,
  });

  const { data: products, isLoading: loadingProducts } = useQuery<ProductReport>({
    queryKey: ['reports', 'products', startDate, endDate],
    queryFn: async () => {
      const res = await api.get(`/reports/products?${range}`);
      return res.data as ProductReport;
    },
    enabled: enabled && activeTab === 'produk',
  });

  const { data: stock, isLoading: loadingStock } = useQuery<StockReport>({
    queryKey: ['reports', 'stock'],
    queryFn: async () => {
      const res = await api.get('/reports/stock');
      return res.data as StockReport;
    },
    enabled: isAdmin && activeTab === 'stok',
  });

  const { data: profit, isLoading: loadingProfit } = useQuery<ProfitLossReport>({
    queryKey: ['reports', 'profit-loss', startDate, endDate],
    queryFn: async () => {
      const res = await api.get(`/reports/profit-loss?${range}`);
      return res.data as ProfitLossReport;
    },
    enabled: enabled && activeTab === 'laba-rugi',
  });

  if (!isAdmin) {
    return (
      <div className="space-y-6">
        <div><h1 className="text-2xl font-bold text-gray-900">Laporan</h1><p className="text-gray-600 mt-1">Laporan penjualan dan keuangan</p></div>
        <Card className="p-6"><p className="text-gray-600">Laporan hanya dapat diakses oleh Admin.</p></Card>
      </div>
    );
  }

  const setPreset = (days: number | 'month') => {
    if (days === 'month') setStartDate(getMonthStartDate());
    else setStartDate(getDateDaysAgo(days));
    setEndDate(getTodayDate());
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div><h1 className="text-2xl font-bold text-gray-900">Laporan</h1><p className="text-gray-600 mt-1">Laporan penjualan dan keuangan</p></div>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => setPreset(0)}>Hari Ini</Button>
          <Button variant="secondary" size="sm" onClick={() => setPreset(7)}>7 Hari</Button>
          <Button variant="secondary" size="sm" onClick={() => setPreset('month')}>Bulan Ini</Button>
        </div>
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div><label className="label">Dari Tanggal</label><Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} /></div>
          <div><label className="label">Sampai Tanggal</label><Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} /></div>
          <span className="text-sm text-gray-500 pb-2">{startDate && endDate ? `${formatDate(startDate)} s.d. ${formatDate(endDate)}` : 'Pilih rentang tanggal'}</span>
        </div>
      </Card>

      <div className="flex gap-2 border-b border-gray-200 overflow-x-auto">
        {tabs.map((tab) => (
          <button key={tab.id} type="button" onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 text-sm font-medium whitespace-nowrap border-b-2 -mb-px ${activeTab === tab.id ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'ringkasan' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <Card className="p-5"><p className="text-sm text-gray-600">Transaksi</p><p className="text-2xl font-bold mt-1">{sales?.summary?.totalTransactions || 0}</p></Card>
            <Card className="p-5"><p className="text-sm text-gray-600">Pendapatan</p><p className="text-2xl font-bold text-success-600 mt-1">{formatCurrency(sales?.summary?.totalRevenue)}</p></Card>
            <Card className="p-5"><p className="text-sm text-gray-600">Modal</p><p className="text-2xl font-bold text-warning-600 mt-1">{formatCurrency(sales?.summary?.totalCost)}</p></Card>
            <Card className="p-5"><p className="text-sm text-gray-600">Laba</p><p className="text-2xl font-bold text-primary-600 mt-1">{formatCurrency(sales?.summary?.totalProfit)}</p></Card>
            <Card className="p-5"><p className="text-sm text-gray-600">Rata-rata / Transaksi</p><p className="text-2xl font-bold mt-1">{formatCurrency(sales?.summary?.averageTransaction)}</p></Card>
          </div>

          {loadingSales ? <TableSkeleton rows={5} columns={4} /> : errorSales ? (
            <Card className="p-6 text-danger-600">Gagal memuat laporan.</Card>
          ) : (
            <>
              <Card>
                <div className="card-header flex items-center justify-between">
                  <h2 className="text-lg font-semibold">Penjualan Harian</h2>
                  <Button size="sm" variant="secondary" onClick={() => downloadCsv('laporan-penjualan-harian.csv', ['Tanggal', 'Transaksi', 'Pendapatan', 'Laba'], (sales?.daily || []).map((d) => [d.date, d.transactions, d.revenue, d.profit]))}>Ekspor CSV</Button>
                </div>
                <div className="card-body p-0">
                  {(sales?.daily || []).length > 0 ? (
                    <div className="table-container"><table className="table"><thead><tr><th>Tanggal</th><th>Transaksi</th><th>Pendapatan</th><th>Laba</th></tr></thead><tbody>
                      {(sales?.daily || []).map((d) => <tr key={d.date}><td className="font-medium">{formatDate(d.date)}</td><td>{d.transactions}</td><td>{formatCurrency(d.revenue)}</td><td className="font-semibold">{formatCurrency(d.profit)}</td></tr>)}
                    </tbody></table></div>
                  ) : <div className="empty-state h-32"><p className="empty-state-title">Belum ada penjualan</p></div>}
                </div>
              </Card>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <Card>
                  <div className="card-header"><h2 className="text-lg font-semibold">Per Kategori</h2></div>
                  <div className="card-body p-0">{(sales?.byCategory || []).length > 0 ? (
                    <div className="table-container"><table className="table"><thead><tr><th>Kategori</th><th>Qty</th><th>Pendapatan</th><th>Laba</th></tr></thead><tbody>
                      {(sales?.byCategory || []).map((c) => <tr key={c.category}><td className="font-medium">{c.category}</td><td>{c.qty}</td><td>{formatCurrency(c.revenue)}</td><td>{formatCurrency(c.profit)}</td></tr>)}
                    </tbody></table></div>
                  ) : <div className="empty-state h-24"><p className="empty-state-title">Belum ada data</p></div>}</div>
                </Card>
                <Card>
                  <div className="card-header"><h2 className="text-lg font-semibold">Per Kasir</h2></div>
                  <div className="card-body p-0">{(sales?.byCashier || []).length > 0 ? (
                    <div className="table-container"><table className="table"><thead><tr><th>Kasir</th><th>Transaksi</th><th>Pendapatan</th></tr></thead><tbody>
                      {(sales?.byCashier || []).map((c) => <tr key={c.cashier}><td className="font-medium">{c.cashier}</td><td>{c.transactions}</td><td>{formatCurrency(c.revenue)}</td></tr>)}
                    </tbody></table></div>
                  ) : <div className="empty-state h-24"><p className="empty-state-title">Belum ada data</p></div>}</div>
                </Card>
                <Card>
                  <div className="card-header"><h2 className="text-lg font-semibold">Metode Pembayaran</h2></div>
                  <div className="card-body p-0">{(sales?.byPaymentMethod || []).length > 0 ? (
                    <div className="table-container"><table className="table"><thead><tr><th>Metode</th><th>Jumlah</th><th>Total</th></tr></thead><tbody>
                      {(sales?.byPaymentMethod || []).map((p) => <tr key={p.method}><td className="font-medium">{p.method}</td><td>{p.count}</td><td>{formatCurrency(p.total)}</td></tr>)}
                    </tbody></table></div>
                  ) : <div className="empty-state h-24"><p className="empty-state-title">Belum ada data</p></div>}</div>
                </Card>
              </div>
            </>
          )}
        </div>
      )}

      {activeTab === 'produk' && (
        <Card>
          <div className="card-header flex items-center justify-between">
            <h2 className="text-lg font-semibold">Laporan Penjualan Produk</h2>
            <Button size="sm" variant="secondary" onClick={() => downloadCsv('laporan-produk.csv', ['SKU', 'Nama', 'Kategori', 'Qty', 'Pendapatan', 'Modal', 'Laba', 'Harga Rata-rata'], (products?.products || []).map((p) => [p.sku, p.name, p.category, p.qty, p.revenue, p.cost, p.profit, p.avgPrice]))}>Ekspor CSV</Button>
          </div>
          <div className="card-body p-0">
            {loadingProducts ? <TableSkeleton rows={5} columns={8} /> : (products?.products || []).length > 0 ? (
              <div className="table-container"><table className="table"><thead><tr><th>SKU</th><th>Nama</th><th>Kategori</th><th>Qty</th><th>Pendapatan</th><th>Modal</th><th>Laba</th><th>Harga Rata-rata</th></tr></thead><tbody>
                {(products?.products || []).map((p) => <tr key={p.productId}><td className="font-medium text-xs">{p.sku}</td><td>{p.name}</td><td>{p.category}</td><td>{p.qty}</td><td>{formatCurrency(p.revenue)}</td><td>{formatCurrency(p.cost)}</td><td className="font-semibold">{formatCurrency(p.profit)}</td><td>{formatCurrency(p.avgPrice)}</td></tr>)}
              </tbody></table></div>
            ) : <div className="empty-state h-40"><p className="empty-state-title">Belum ada penjualan produk</p><p className="empty-state-description">Coba ubah rentang tanggal.</p></div>}
          </div>
        </Card>
      )}

      {activeTab === 'stok' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card className="p-5"><p className="text-sm text-gray-600">Total Produk</p><p className="text-2xl font-bold mt-1">{stock?.summary?.totalProducts || 0}</p></Card>
            <Card className="p-5"><p className="text-sm text-gray-600">Stok Rendah</p><p className="text-2xl font-bold text-warning-600 mt-1">{stock?.summary?.lowStockCount || 0}</p></Card>
            <Card className="p-5"><p className="text-sm text-gray-600">Stok Habis</p><p className="text-2xl font-bold text-danger-600 mt-1">{stock?.summary?.outOfStockCount || 0}</p></Card>
            <Card className="p-5"><p className="text-sm text-gray-600">Nilai Stok</p><p className="text-2xl font-bold text-primary-600 mt-1">{formatCurrency(stock?.summary?.totalStockValue)}</p></Card>
          </div>
          <Card>
            <div className="card-header flex items-center justify-between">
              <h2 className="text-lg font-semibold">Laporan Stok</h2>
              <Button size="sm" variant="secondary" onClick={() => downloadCsv('laporan-stok.csv', ['SKU', 'Nama', 'Kategori', 'Stok', 'Minimum', 'Nilai Stok'], (stock?.products || []).map((p) => [p.sku, p.name, p.category, p.stockQty, p.minStock, p.stockValue]))}>Ekspor CSV</Button>
            </div>
            <div className="card-body p-0">
              {loadingStock ? <TableSkeleton rows={5} columns={7} /> : (stock?.products || []).length > 0 ? (
                <div className="table-container"><table className="table"><thead><tr><th>SKU</th><th>Nama</th><th>Kategori</th><th>Stok</th><th>Minimum</th><th>Harga Jual</th><th>Nilai Stok</th></tr></thead><tbody>
                  {(stock?.products || []).map((p) => <tr key={p.id}><td className="font-medium text-xs">{p.sku}</td><td>{p.name}</td><td>{p.category}</td><td><span className={`badge ${p.isOutOfStock ? 'badge-danger' : p.isLowStock ? 'badge-warning' : 'badge-success'}`}>{p.isDigital ? 'Digital' : p.stockQty}</span></td><td>{p.minStock}</td><td>{formatCurrency(p.sellPrice)}</td><td>{formatCurrency(p.stockValue)}</td></tr>)}
                </tbody></table></div>
              ) : <div className="empty-state h-40"><p className="empty-state-title">Belum ada produk aktif</p></div>}
            </div>
          </Card>
        </div>
      )}

      {activeTab === 'laba-rugi' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Card className="p-5"><p className="text-sm text-gray-600">Pendapatan</p><p className="text-2xl font-bold text-success-600 mt-1">{formatCurrency(profit?.revenue)}</p></Card>
            <Card className="p-5"><p className="text-sm text-gray-600">Harga Pokok Penjualan</p><p className="text-2xl font-bold text-warning-600 mt-1">{formatCurrency(profit?.cogs)}</p></Card>
            <Card className="p-5"><p className="text-sm text-gray-600">Laba Kotor</p><p className="text-2xl font-bold text-primary-600 mt-1">{formatCurrency(profit?.grossProfit)}</p></Card>
            <Card className="p-5"><p className="text-sm text-gray-600">Margin Kotor</p><p className="text-2xl font-bold mt-1">{profit?.grossMargin || 0}%</p></Card>
          </div>
          <Card className="p-6">
            <h2 className="text-lg font-semibold mb-4">Ringkasan Laba Rugi</h2>
            {loadingProfit ? <TableSkeleton rows={4} columns={2} /> : (
              <div className="space-y-3 max-w-xl text-sm">
                <div className="flex justify-between py-2 border-b border-gray-100"><span className="text-gray-600">Pendapatan penjualan</span><span className="font-medium">{formatCurrency(profit?.revenue)}</span></div>
                <div className="flex justify-between py-2 border-b border-gray-100"><span className="text-gray-600">Harga pokok penjualan</span><span className="font-medium">-{formatCurrency(profit?.cogs)}</span></div>
                <div className="flex justify-between py-2 font-bold text-lg"><span>Laba kotor</span><span>{formatCurrency(profit?.grossProfit)}</span></div>
                <p className="text-gray-500 text-xs">Periode: {formatDate(startDate)} s.d. {formatDate(endDate)}</p>
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
