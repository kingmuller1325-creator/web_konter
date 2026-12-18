import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';
import { Card } from '../../components/ui/Card';
import { Modal } from '../../components/ui/Modal';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { TableSkeleton } from '../../components/ui/Skeleton';
import { formatCurrency, formatDateTime } from '../../utils/format';
import { PaginatedResponse, Shift } from '../../types';
import { useAuthStore } from '../../stores/authStore';
import toast from 'react-hot-toast';

export function ShiftsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const [showOpen, setShowOpen] = useState(false);
  const [openingCash, setOpeningCash] = useState('0');
  const [openingNote, setOpeningNote] = useState('');
  const [isOpening, setIsOpening] = useState(false);

  const [closeTarget, setCloseTarget] = useState<Shift | null>(null);
  const [closingCash, setClosingCash] = useState('');
  const [closingNote, setClosingNote] = useState('');
  const [isClosing, setIsClosing] = useState(false);
  const [closeSummary, setCloseSummary] = useState<any>(null);

  const { data, isLoading } = useQuery<Shift[]>({
    queryKey: ['shifts'],
    queryFn: async () => {
      const res = await api.get<PaginatedResponse<Shift>>('/shifts?limit=50');
      return (res.data as any)?.data || [];
    },
  });

  const { data: currentShift } = useQuery({
    queryKey: ['shift', 'current'],
    queryFn: async () => {
      const res = await api.get('/shifts/current');
      return (res.data as any) ?? null;
    },
  });

  const shifts = data || [];
  const myOpenShift = currentShift && (currentShift as any).status === 'OPEN' ? (currentShift as Shift) : null;

  const openShift = async () => {
    const amount = Number(openingCash);
    if (Number.isNaN(amount) || amount < 0) {
      toast.error('Kas awal tidak valid');
      return;
    }
    setIsOpening(true);
    try {
      const res = await api.post('/shifts/open', { openingCash: amount, notes: openingNote || undefined });
      if (res.success) {
        toast.success('Shift berhasil dibuka');
        setShowOpen(false);
        setOpeningCash('0');
        setOpeningNote('');
        queryClient.invalidateQueries({ queryKey: ['shifts'] });
        queryClient.invalidateQueries({ queryKey: ['shift', 'current'] });
      } else {
        toast.error(res.error?.message || 'Gagal membuka shift');
      }
    } catch (e: any) {
      toast.error(e?.message || 'Gagal membuka shift');
    } finally {
      setIsOpening(false);
    }
  };

  const openCloseModal = async (shift: Shift) => {
    setCloseTarget(shift);
    setClosingCash('');
    setClosingNote('');
    setCloseSummary(null);
    const res = await api.get(`/shifts/${shift.id}/summary`);
    if (res.success) setCloseSummary(res.data);
  };

  const expectedCash = useMemo(() => {
    if (!closeSummary) return null;
    const opening = Number(closeSummary.shift?.openingCash ?? closeTarget?.openingCash ?? 0);
    const cashSales = Number(closeSummary.byPaymentMethod?.CASH?.total ?? 0);
    return opening + cashSales;
  }, [closeSummary, closeTarget]);

  const difference = useMemo(() => {
    if (expectedCash === null) return null;
    const closing = Number(closingCash);
    if (Number.isNaN(closing)) return null;
    return closing - expectedCash;
  }, [expectedCash, closingCash]);

  const closeShift = async () => {
    if (!closeTarget) return;
    const amount = Number(closingCash);
    if (Number.isNaN(amount) || amount < 0) {
      toast.error('Kas akhir tidak valid');
      return;
    }
    setIsClosing(true);
    try {
      const res = await api.put(`/shifts/${closeTarget.id}/close`, { closingCash: amount, notes: closingNote || undefined });
      if (res.success) {
        toast.success('Shift berhasil ditutup');
        setCloseTarget(null);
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

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Shift</h1>
          <p className="text-gray-600 mt-1">Kelola shift kasir</p>
        </div>
        <div className="flex gap-2">
          {myOpenShift && (
            <Button variant="secondary" onClick={() => openCloseModal(myOpenShift)}>Tutup Shift</Button>
          )}
          <Button onClick={() => setShowOpen(true)} disabled={!!myOpenShift}>Buka Shift</Button>
        </div>
      </div>

      {myOpenShift && (
        <Card className="p-4 border-success-200 bg-success-50">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div>
              <p className="font-medium text-success-800">Shift sedang dibuka</p>
              <p className="text-sm text-success-700">Mulai: {formatDateTime(myOpenShift.openedAt)} · Kas awal: {formatCurrency(Number(myOpenShift.openingCash))}</p>
            </div>
            <Button size="sm" variant="secondary" onClick={() => openCloseModal(myOpenShift)}>Tutup Shift</Button>
          </div>
        </Card>
      )}

      <Card>
        <div className="card-header">
          <h2 className="text-lg font-semibold text-gray-900">Daftar Shift</h2>
        </div>
        <div className="card-body p-0">
          {isLoading ? (
            <TableSkeleton rows={5} columns={6} />
          ) : shifts.length > 0 ? (
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>Kasir</th>
                    <th>Mulai</th>
                    <th>Selesai</th>
                    <th>Kas Awal</th>
                    <th>Status</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {shifts.map((shift: any) => {
                    const isMine = shift.cashierId === user?.id;
                    return (
                      <tr key={shift.id} className="cursor-pointer hover:bg-gray-50" onClick={() => navigate(`/shifts/${shift.id}`)}>
                        <td className="font-medium">{shift.cashier?.name || '-'}</td>
                        <td>{formatDateTime(shift.openedAt)}</td>
                        <td>{shift.closedAt ? formatDateTime(shift.closedAt) : '-'}</td>
                        <td>{formatCurrency(Number(shift.openingCash))}</td>
                        <td>
                          <span className={`badge ${shift.status === 'OPEN' ? 'badge-success' : 'badge-gray'}`}>
                            {shift.status === 'OPEN' ? 'Buka' : 'Tutup'}
                          </span>
                        </td>
                        <td>
                          {shift.status === 'OPEN' && isMine ? (
                            <Button size="sm" variant="secondary" onClick={(e) => { e.stopPropagation(); openCloseModal(shift); }}>
                              Tutup
                            </Button>
                          ) : (
                            <span className="text-sm text-gray-400">-</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-state h-48">
              <p className="empty-state-title">Belum ada shift</p>
              <p className="empty-state-description">Buka shift pertama Anda</p>
              <Button className="mt-2" onClick={() => setShowOpen(true)}>Buka Shift</Button>
            </div>
          )}
        </div>
      </Card>

      <Modal isOpen={showOpen} onClose={() => setShowOpen(false)} title="Buka Shift" size="sm">
        <div className="space-y-4">
          <div>
            <label className="label">Kas Awal</label>
            <Input type="number" min={0} value={openingCash} onChange={(e) => setOpeningCash(e.target.value)} />
          </div>
          <div>
            <label className="label">Catatan (opsional)</label>
            <Input value={openingNote} onChange={(e) => setOpeningNote(e.target.value)} placeholder="Contoh: Shift pagi" />
          </div>
          <div className="flex gap-2">
            <Button className="flex-1" onClick={openShift} loading={isOpening}>Buka Shift</Button>
            <Button variant="secondary" onClick={() => setShowOpen(false)}>Batal</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={!!closeTarget} onClose={() => setCloseTarget(null)} title="Tutup Shift" size="md">
        <div className="space-y-4">
          <div className="p-3 bg-gray-50 rounded-lg text-sm space-y-1">
            <div className="flex justify-between"><span className="text-gray-600">Kas Awal</span><span className="font-medium">{formatCurrency(Number(closeSummary?.shift?.openingCash ?? closeTarget?.openingCash ?? 0))}</span></div>
            <div className="flex justify-between"><span className="text-gray-600">Penjualan Tunai (shift)</span><span className="font-medium">{formatCurrency(Number(closeSummary?.byPaymentMethod?.CASH?.total ?? 0))}</span></div>
            <div className="flex justify-between border-t border-gray-200 pt-1"><span className="text-gray-700">Kas Diharapkan</span><span className="font-semibold">{expectedCash === null ? '-' : formatCurrency(expectedCash)}</span></div>
          </div>
          <div>
            <label className="label">Kas Akhir (fisik)</label>
            <Input type="number" min={0} value={closingCash} onChange={(e) => setClosingCash(e.target.value)} placeholder="Masukkan jumlah uang fisik" />
          </div>
          {difference !== null && closingCash !== '' && (
            <div className={`text-sm font-medium ${difference === 0 ? 'text-success-600' : difference > 0 ? 'text-warning-600' : 'text-danger-600'}`}>
              Selisih: {difference > 0 ? '+' : ''}{formatCurrency(difference)} {difference === 0 ? '(pas)' : difference > 0 ? '(lebih)' : '(kurang)'}
            </div>
          )}
          <div>
            <label className="label">Catatan (opsional)</label>
            <Input value={closingNote} onChange={(e) => setClosingNote(e.target.value)} placeholder="Catatan penutupan shift" />
          </div>
          <div className="flex gap-2">
            <Button className="flex-1" onClick={closeShift} loading={isClosing} disabled={closingCash === ''}>Tutup Shift</Button>
            <Button variant="secondary" onClick={() => setCloseTarget(null)}>Batal</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
