import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../../services/api';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { TableSkeleton } from '../../components/ui/Skeleton';
import { formatCurrency, formatDateTime, getDateDaysAgo } from '../../utils/format';
import { Transaction } from '../../types';

const statusLabel: Record<string, string> = {
  COMPLETED: 'Selesai',
  VOIDED: 'Dibatalkan',
  PENDING_SYNC: 'Menunggu Sinkron',
  FAILED: 'Gagal',
};

const methodLabel: Record<string, string> = {
  CASH: 'Tunai',
  QRIS: 'QRIS',
  TRANSFER: 'Transfer',
  EWALLET: 'E-Wallet',
  SPLIT: 'Campuran',
};

export function TransactionsPage() {
  const [startDate, setStartDate] = useState(getDateDaysAgo(30));
  const [endDate, setEndDate] = useState('');
  const [status, setStatus] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [page, setPage] = useState(1);
  const limit = 20;

  const { data, isLoading, isError } = useQuery({
    queryKey: ['transactions', { page, startDate, endDate, status, paymentMethod }],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: String(limit) });
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', `${endDate}T23:59:59`);
      if (status) params.set('status', status);
      if (paymentMethod) params.set('paymentMethod', paymentMethod);
      const res = await api.get<any>(`/transactions?${params.toString()}`);
      return res.data as { data: Transaction[]; total: number };
    },
  });

  const transactions = data?.data || [];
  const total = data?.total || 0;
  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Transaksi</h1>
        <p className="text-gray-600 mt-1">Riwayat seluruh transaksi penjualan</p>
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap gap-3 items-end">
          <div>
            <label className="label">Dari Tanggal</label>
            <Input type="date" value={startDate} onChange={(e) => { setStartDate(e.target.value); setPage(1); }} />
          </div>
          <div>
            <label className="label">Sampai Tanggal</label>
            <Input type="date" value={endDate} onChange={(e) => { setEndDate(e.target.value); setPage(1); }} />
          </div>
          <div>
            <label className="label">Status</label>
            <select className="input md:w-44" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
              <option value="">Semua Status</option>
              <option value="COMPLETED">Selesai</option>
              <option value="VOIDED">Dibatalkan</option>
              <option value="PENDING_SYNC">Menunggu Sinkron</option>
              <option value="FAILED">Gagal</option>
            </select>
          </div>
          <div>
            <label className="label">Pembayaran</label>
            <select className="input md:w-40" value={paymentMethod} onChange={(e) => { setPaymentMethod(e.target.value); setPage(1); }}>
              <option value="">Semua Metode</option>
              <option value="CASH">Tunai</option>
              <option value="QRIS">QRIS</option>
              <option value="TRANSFER">Transfer</option>
              <option value="EWALLET">E-Wallet</option>
              <option value="SPLIT">Campuran</option>
            </select>
          </div>
          <Button variant="secondary" onClick={() => { setStartDate(''); setEndDate(''); setStatus(''); setPaymentMethod(''); setPage(1); }}>Reset</Button>
        </div>
      </Card>

      <Card>
        <div className="card-header flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900">Daftar Transaksi</h2>
          <span className="text-sm text-gray-500">{total} transaksi</span>
        </div>
        <div className="card-body p-0">
          {isLoading ? <TableSkeleton rows={6} columns={8} /> : isError ? (
            <div className="empty-state h-40"><p className="empty-state-title">Gagal memuat transaksi</p><p className="empty-state-description">Periksa koneksi lalu muat ulang halaman.</p></div>
          ) : transactions.length > 0 ? (
            <div className="table-container">
              <table className="table">
                <thead><tr><th>Waktu</th><th>No. Transaksi</th><th>Pelanggan</th><th>Kasir</th><th>Total</th><th>Pembayaran</th><th>Status</th><th>Aksi</th></tr></thead>
                <tbody>
                  {transactions.map((txn) => (
                    <tr key={txn.id}>
                      <td className="whitespace-nowrap">{formatDateTime(txn.createdAt)}</td>
                      <td className="font-medium text-xs">{txn.clientTxnId}</td>
                      <td>{txn.customer?.name || 'Umum'}</td>
                      <td>{txn.cashier?.name || '-'}</td>
                      <td className="font-semibold">{formatCurrency(txn.total)}</td>
                      <td><span className="badge badge-gray">{methodLabel[txn.paymentMethod] || txn.paymentMethod}</span></td>
                      <td>
                        <span className={`badge ${txn.status === 'COMPLETED' ? 'badge-success' : txn.status === 'VOIDED' ? 'badge-danger' : 'badge-warning'}`}>
                          {statusLabel[txn.status] || txn.status}
                        </span>
                      </td>
                      <td><Link to={`/transactions/${txn.id}`} className="text-sm text-primary-600 hover:underline">Detail</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-state h-48"><p className="empty-state-title">Belum ada transaksi</p><p className="empty-state-description">Transaksi akan muncul setelah ada penjualan.</p></div>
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
