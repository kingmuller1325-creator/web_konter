import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { Input } from '../../components/ui/Input';
import { TableSkeleton } from '../../components/ui/Skeleton';
import { formatCurrency, formatDateTime } from '../../utils/format';
import { useAuthStore } from '../../stores/authStore';
import toast from 'react-hot-toast';

export function ShiftDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const [showClose, setShowClose] = useState(false);
  const [closingCash, setClosingCash] = useState('');
  const [closingNote, setClosingNote] = useState('');
  const [isClosing, setIsClosing] = useState(false);

  const { data: shift, isLoading } = useQuery({
    queryKey: ['shift', id],
    queryFn: async () => {
      const res = await api.get(`/shifts/${id}`);
      return (res.data as any) || null;
    },
    enabled: !!id,
  });

  const summary = useMemo(() => {
    if (!shift) return null;
    const txns = (shift.transactions || []) as any[];
    const completed = txns.filter((t) => t.status === 'COMPLETED');
    const voided = txns.filter((t) => t.status === 'VOIDED');
    const revenue = completed.reduce((s, t) => s + Number(t.total || 0), 0);
    const cashSales = completed.reduce((s, t) => s + (t.payments || []).filter((p: any) => p.method === 'CASH').reduce((a: number, p: any) => a + Number(p.amount || 0), 0), 0);
    const expectedCash = Number(shift.openingCash || 0) + cashSales;
    return { total: completed.length, voided: voided.length, revenue, cashSales, expectedCash };
  }, [shift]);

  const closeShift = async () => {
    if (!id) return;
    const amount = Number(closingCash);
    if (Number.isNaN(amount) || amount < 0) { toast.error('Kas akhir tidak valid'); return; }
    setIsClosing(true);
    try {
      const res = await api.put(`/shifts/${id}/close`, { closingCash: amount, notes: closingNote || undefined });
      if (res.success) {
        toast.success('Shift berhasil ditutup');
        setShowClose(false);
        queryClient.invalidateQueries({ queryKey: ['shift', id] });
        queryClient.invalidateQueries({ queryKey: ['shifts'] });
        queryClient.invalidateQueries({ queryKey: ['shift', 'current'] });
      } else {
        toast.error(res.error?.message || 'Gagal menutup shift');
      }
    } catch (e: any) {
      toast.error(e?.message || 'Gagal menutup shift');
    } finally {
      setIsClosing(false);
    }
  };

  if (isLoading) {
    return <div className="space-y-6"><TableSkeleton rows={4} columns={4} /></div>;
  }

  if (!shift) {
    return (
      <div className="space-y-6">
        <Button variant="secondary" onClick={() => navigate('/shifts')}>Kembali</Button>
        <Card className="p-6"><p className="text-gray-600">Shift tidak ditemukan.</p></Card>
      </div>
    );
  }

  const isMine = shift.cashierId === user?.id;
  const canClose = shift.status === 'OPEN' && isMine;
  const difference = closingCash !== '' && summary ? Number(closingCash) - summary.expectedCash : null;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Detail Shift</h1>
          <p className="text-gray-600 mt-1">Informasi shift kasir</p>
        </div>
        <div className="flex gap-2">
          {canClose && <Button onClick={() => setShowClose(true)}>Tutup Shift</Button>}
          <Button variant="secondary" onClick={() => navigate('/shifts')}>Kembali</Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="p-5 space-y-3">
          <h2 className="text-lg font-semibold text-gray-900">Informasi Shift</h2>
          <div className="text-sm space-y-2">
            <div className="flex justify-between"><span className="text-gray-500">Kasir</span><span className="font-medium">{shift.cashier?.name || '-'}</span></div>
            <div className="flex justify-between"><span className="text-gray-500">Status</span><span className={`badge ${shift.status === 'OPEN' ? 'badge-success' : 'badge-gray'}`}>{shift.status === 'OPEN' ? 'Buka' : 'Tutup'}</span></div>
            <div className="flex justify-between"><span className="text-gray-500">Mulai</span><span>{formatDateTime(shift.openedAt)}</span></div>
            <div className="flex justify-between"><span className="text-gray-500">Selesai</span><span>{shift.closedAt ? formatDateTime(shift.closedAt) : '-'}</span></div>
            <div className="flex justify-between"><span className="text-gray-500">Kas Awal</span><span>{formatCurrency(Number(shift.openingCash || 0))}</span></div>
            <div className="flex justify-between"><span className="text-gray-500">Kas Akhir</span><span>{shift.closingCash != null ? formatCurrency(Number(shift.closingCash)) : '-'}</span></div>
            <div className="flex justify-between"><span className="text-gray-500">Kas Diharapkan</span><span>{shift.expectedCash != null ? formatCurrency(Number(shift.expectedCash)) : (summary ? formatCurrency(summary.expectedCash) : '-')}</span></div>
            <div className="flex justify-between"><span className="text-gray-500">Selisih</span><span>{shift.difference != null ? formatCurrency(Number(shift.difference)) : '-'}</span></div>
            {shift.notes && <div className="flex justify-between"><span className="text-gray-500">Catatan</span><span className="text-right">{shift.notes}</span></div>}
          </div>
        </Card>

        <Card className="p-5 space-y-3">
          <h2 className="text-lg font-semibold text-gray-900">Ringkasan Penjualan</h2>
          <div className="text-sm space-y-2">
            <div className="flex justify-between"><span className="text-gray-500">Transaksi selesai</span><span className="font-medium">{summary?.total ?? 0}</span></div>
            <div className="flex justify-between"><span className="text-gray-500">Transaksi void</span><span className="font-medium">{summary?.voided ?? 0}</span></div>
            <div className="flex justify-between"><span className="text-gray-500">Total pendapatan</span><span className="font-medium text-primary-600">{formatCurrency(summary?.revenue ?? 0)}</span></div>
            <div className="flex justify-between"><span className="text-gray-500">Penjualan tunai</span><span className="font-medium">{formatCurrency(summary?.cashSales ?? 0)}</span></div>
          </div>
        </Card>
      </div>

      <Card>
        <div className="card-header">
          <h2 className="text-lg font-semibold text-gray-900">Transaksi pada Shift Ini</h2>
        </div>
        <div className="card-body p-0">
          {(shift.transactions || []).length === 0 ? (
            <div className="empty-state h-40">
              <p className="empty-state-title">Belum ada transaksi</p>
            </div>
          ) : (
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>Waktu</th>
                    <th>Invoice</th>
                    <th>Metode</th>
                    <th>Total</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(shift.transactions || []).map((t: any) => (
                    <tr key={t.id} className="cursor-pointer hover:bg-gray-50" onClick={() => navigate(`/transactions/${t.id}`)}>
                      <td>{formatDateTime(t.createdAt)}</td>
                      <td className="font-medium">{t.invoiceNumber || t.id.slice(0, 8)}</td>
                      <td>{t.paymentMethod}</td>
                      <td>{formatCurrency(Number(t.total || 0))}</td>
                      <td><span className={`badge ${t.status === 'COMPLETED' ? 'badge-success' : t.status === 'VOIDED' ? 'badge-danger' : 'badge-gray'}`}>{t.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Card>

      <Modal isOpen={showClose} onClose={() => setShowClose(false)} title="Tutup Shift" size="md">
        <div className="space-y-4">
          <div className="p-3 bg-gray-50 rounded-lg text-sm space-y-1">
            <div className="flex justify-between"><span className="text-gray-600">Kas Awal</span><span className="font-medium">{formatCurrency(Number(shift.openingCash || 0))}</span></div>
            <div className="flex justify-between"><span className="text-gray-600">Penjualan Tunai</span><span className="font-medium">{formatCurrency(summary?.cashSales ?? 0)}</span></div>
            <div className="flex justify-between border-t border-gray-200 pt-1"><span className="text-gray-700">Kas Diharapkan</span><span className="font-semibold">{formatCurrency(summary?.expectedCash ?? 0)}</span></div>
          </div>
          <div>
            <label className="label">Kas Akhir (fisik)</label>
            <Input type="number" min={0} value={closingCash} onChange={(e) => setClosingCash(e.target.value)} />
          </div>
          {difference !== null && (
            <div className={`text-sm font-medium ${difference === 0 ? 'text-success-600' : difference > 0 ? 'text-warning-600' : 'text-danger-600'}`}>
              Selisih: {difference > 0 ? '+' : ''}{formatCurrency(difference)} {difference === 0 ? '(pas)' : difference > 0 ? '(lebih)' : '(kurang)'}
            </div>
          )}
          <div>
            <label className="label">Catatan (opsional)</label>
            <Input value={closingNote} onChange={(e) => setClosingNote(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <Button className="flex-1" onClick={closeShift} loading={isClosing} disabled={closingCash === ''}>Tutup Shift</Button>
            <Button variant="secondary" onClick={() => setShowClose(false)}>Batal</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
