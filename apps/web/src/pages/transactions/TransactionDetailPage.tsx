import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { ReceiptModal } from '../../components/pos/ReceiptModal';
import { useAuthStore } from '../../stores/authStore';
import { formatCurrency, formatDateTime } from '../../utils/format';
import { ReceiptData, Transaction } from '../../types';
import toast from 'react-hot-toast';

const statusLabel: Record<string, string> = {
  COMPLETED: 'Selesai', VOIDED: 'Dibatalkan', PENDING_SYNC: 'Menunggu Sinkron', FAILED: 'Gagal',
};
const methodLabel: Record<string, string> = {
  CASH: 'Tunai', QRIS: 'QRIS', TRANSFER: 'Transfer', EWALLET: 'E-Wallet', SPLIT: 'Campuran',
};

export function TransactionDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const isAdmin = user?.role === 'ADMIN';
  const [showVoid, setShowVoid] = useState(false);
  const [voidReason, setVoidReason] = useState('');
  const [showReceipt, setShowReceipt] = useState(false);

  const { data: txn, isLoading, isError } = useQuery({
    queryKey: ['transaction', id],
    queryFn: async () => {
      const res = await api.get(`/transactions/${id}`);
      return res.data as Transaction;
    },
    enabled: !!id,
  });

  const voidMutation = useMutation({
    mutationFn: (reason: string) => api.put(`/transactions/${id}/void`, { reason }),
    onSuccess: (res) => {
      if (res.success) {
        toast.success('Transaksi berhasil dibatalkan');
        setShowVoid(false);
        setVoidReason('');
        queryClient.invalidateQueries({ queryKey: ['transaction', id] });
        queryClient.invalidateQueries({ queryKey: ['transactions'] });
        queryClient.invalidateQueries({ queryKey: ['reports'] });
        queryClient.invalidateQueries({ queryKey: ['inventory'] });
      } else {
        toast.error(res.error?.message || 'Gagal membatalkan transaksi');
      }
    },
    onError: (e: any) => toast.error(e?.message || 'Gagal membatalkan transaksi'),
  });

  if (isLoading) {
    return <Card className="p-6"><p className="text-gray-500">Memuat detail transaksi...</p></Card>;
  }
  if (isError || !txn) {
    return (
      <div className="space-y-6">
        <Button variant="secondary" onClick={() => navigate('/transactions')}>Kembali</Button>
        <Card className="p-6"><p className="text-danger-600">Transaksi tidak ditemukan.</p></Card>
      </div>
    );
  }

  const receipt: ReceiptData = {
    outletName: user?.outlet?.name || 'KonterOS',
    outletAddress: user?.outlet?.address,
    outletPhone: user?.outlet?.phone,
    cashierName: txn.cashier?.name || '-',
    customerName: txn.customer?.name,
    clientTxnId: txn.clientTxnId,
    invoiceNumber: txn.clientTxnId,
    createdAt: txn.createdAt,
    items: txn.items.map((item) => ({
      name: item.productName,
      sku: item.productSku,
      qty: Number(item.qty),
      unitPrice: Number(item.unitPrice),
      discount: Number(item.discount),
      subtotal: Number(item.subtotal),
    })),
    subtotal: Number(txn.subtotal),
    discount: Number(txn.discount),
    total: Number(txn.total),
    paymentMethod: txn.paymentMethod,
    payments: (txn.payments || []).map((p) => ({ method: p.method, amount: Number(p.amount), reference: p.reference })),
    cashReceived: txn.paymentMethod === 'CASH' ? Number(txn.payments?.[0]?.amount || txn.total) : undefined,
    change: txn.paymentMethod === 'CASH' ? Math.max(0, Number(txn.payments?.[0]?.amount || 0) - Number(txn.total)) : undefined,
    note: txn.note,
    isOffline: false,
  };

  const infoRows = [
    { label: 'No. Transaksi', value: txn.clientTxnId },
    { label: 'Waktu', value: formatDateTime(txn.createdAt) },
    { label: 'Kasir', value: txn.cashier?.name || '-' },
    { label: 'Pelanggan', value: txn.customer?.name || 'Umum' },
    { label: 'Metode Pembayaran', value: methodLabel[txn.paymentMethod] || txn.paymentMethod },
    { label: 'Status', value: statusLabel[txn.status] || txn.status },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Detail Transaksi</h1>
          <p className="text-gray-600 mt-1">{txn.clientTxnId}</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Button variant="secondary" onClick={() => setShowReceipt(true)}>Cetak Ulang Struk</Button>
          {isAdmin && txn.status === 'COMPLETED' && (
            <Button variant="danger" onClick={() => setShowVoid(true)}>Batalkan Transaksi</Button>
          )}
          <Button variant="ghost" onClick={() => navigate('/transactions')}>Kembali</Button>
        </div>
      </div>

      <Card className="p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Informasi Transaksi</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {infoRows.map((row) => (
            <div key={row.label}>
              <p className="text-xs text-gray-500">{row.label}</p>
              <p className="font-medium text-gray-900">{row.value}</p>
            </div>
          ))}
        </div>
        {txn.voidReason && (
          <div className="mt-4 p-3 bg-danger-50 rounded-lg text-sm text-danger-700">
            Alasan pembatalan: {txn.voidReason}
          </div>
        )}
        {txn.note && <div className="mt-4 text-sm text-gray-600">Catatan: {txn.note}</div>}
      </Card>

      <Card>
        <div className="card-header"><h2 className="text-lg font-semibold text-gray-900">Item Transaksi</h2></div>
        <div className="card-body p-0">
          <div className="table-container">
            <table className="table">
              <thead><tr><th>Produk</th><th>SKU</th><th>Qty</th><th>Harga</th><th>Diskon</th><th>Subtotal</th></tr></thead>
              <tbody>
                {txn.items.map((item) => (
                  <tr key={item.id}>
                    <td className="font-medium">{item.productName}</td>
                    <td className="text-xs text-gray-500">{item.productSku}</td>
                    <td>{Number(item.qty)}</td>
                    <td>{formatCurrency(Number(item.unitPrice))}</td>
                    <td>{Number(item.discount) > 0 ? `-${formatCurrency(Number(item.discount))}` : '-'}</td>
                    <td className="font-semibold">{formatCurrency(Number(item.subtotal))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Pembayaran</h2>
          {(txn.payments || []).length > 0 ? (
            <div className="space-y-3">
              {txn.payments.map((payment) => (
                <div key={payment.id} className="flex justify-between text-sm">
                  <span className="text-gray-600">{methodLabel[payment.method] || payment.method}{payment.reference ? ` (${payment.reference})` : ''}</span>
                  <span className="font-medium">{formatCurrency(Number(payment.amount))}</span>
                </div>
              ))}
            </div>
          ) : <p className="text-gray-500 text-sm">Tidak ada data pembayaran.</p>}
        </Card>
        <Card className="p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Ringkasan</h2>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-gray-600">Subtotal</span><span>{formatCurrency(Number(txn.subtotal))}</span></div>
            {Number(txn.discount) > 0 && <div className="flex justify-between text-success-600"><span>Diskon</span><span>-{formatCurrency(Number(txn.discount))}</span></div>}
            {Number(txn.tax) > 0 && <div className="flex justify-between"><span>Pajak</span><span>{formatCurrency(Number(txn.tax))}</span></div>}
            <div className="flex justify-between font-bold text-lg pt-2 border-t border-gray-200"><span>Total</span><span>{formatCurrency(Number(txn.total))}</span></div>
          </div>
        </Card>
      </div>

      <Modal isOpen={showVoid} onClose={() => setShowVoid(false)} title="Batalkan Transaksi" size="sm">
        <div className="space-y-4">
          <p className="text-sm text-gray-600">Pembatalan akan mengembalikan stok produk. Tindakan ini tidak dapat dibatalkan.</p>
          <div>
            <label className="label">Alasan Pembatalan *</label>
            <textarea className="input min-h-[90px]" value={voidReason} onChange={(e) => setVoidReason(e.target.value)} placeholder="Minimal 5 karakter" />
          </div>
          <div className="flex gap-2">
            <Button variant="danger" className="flex-1" loading={voidMutation.isPending} disabled={voidReason.trim().length < 5} onClick={() => voidMutation.mutate(voidReason.trim())}>Batalkan Transaksi</Button>
            <Button variant="secondary" onClick={() => setShowVoid(false)}>Tutup</Button>
          </div>
        </div>
      </Modal>

      <ReceiptModal isOpen={showReceipt} onClose={() => setShowReceipt(false)} data={receipt} onPrint={() => window.print()} />
    </div>
  );
}
