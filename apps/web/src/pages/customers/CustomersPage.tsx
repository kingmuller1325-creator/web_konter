import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../../services/api';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { TableSkeleton } from '../../components/ui/Skeleton';
import { Customer } from '../../types';
import toast from 'react-hot-toast';

export function CustomersPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [page, setPage] = useState(1);
  const limit = 20;

  const { data, isLoading } = useQuery({
    queryKey: ['customers', { page, search }],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: String(limit) });
      if (search) params.set('search', search);
      const res = await api.get<any>(`/customers?${params.toString()}`);
      return res.data as { data: Customer[]; total: number };
    },
  });

  const customers = data?.data || [];
  const total = data?.total || 0;
  const totalPages = Math.max(1, Math.ceil(total / limit));

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/customers/${id}`),
    onSuccess: (res) => {
      if (res.success) { toast.success('Pelanggan dihapus'); queryClient.invalidateQueries({ queryKey: ['customers'] }); }
      else toast.error(res.error?.message || 'Gagal menghapus pelanggan');
    },
    onError: (e: any) => toast.error(e?.message || 'Gagal menghapus pelanggan'),
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Pelanggan</h1>
          <p className="text-gray-600 mt-1">Kelola data pelanggan</p>
        </div>
        <Link to="/customers/new" className="btn-primary">Tambah Pelanggan</Link>
      </div>

      <Card className="p-4">
        <div className="flex gap-2">
          <Input placeholder="Cari nama / telepon / email..." value={searchInput} onChange={(e) => setSearchInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (setPage(1), setSearch(searchInput.trim()))} />
          <Button variant="secondary" onClick={() => { setPage(1); setSearch(searchInput.trim()); }}>Cari</Button>
        </div>
      </Card>

      <Card>
        <div className="card-header flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900">Daftar Pelanggan</h2>
          <span className="text-sm text-gray-500">{total} pelanggan</span>
        </div>
        <div className="card-body p-0">
          {isLoading ? (
            <TableSkeleton rows={5} columns={5} />
          ) : customers.length > 0 ? (
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>Nama</th>
                    <th>No. Telepon</th>
                    <th>Email</th>
                    <th>Alamat</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {customers.map((customer: any) => (
                    <tr key={customer.id}>
                      <td className="font-medium">{customer.name}</td>
                      <td>{customer.phone || '-'}</td>
                      <td>{customer.email || '-'}</td>
                      <td>{customer.address || '-'}</td>
                      <td>
                        <div className="flex gap-2">
                          <Button size="sm" variant="secondary" onClick={() => navigate(`/customers/${customer.id}/edit`)}>Edit</Button>
                          <Button size="sm" variant="danger" onClick={() => { if (confirm(`Hapus pelanggan "${customer.name}"?`)) deleteMutation.mutate(customer.id); }}>Hapus</Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-state h-48">
              <p className="empty-state-title">Belum ada pelanggan</p>
              <p className="empty-state-description">Tambahkan pelanggan pertama Anda</p>
              <Link to="/customers/new" className="btn-primary mt-2">Tambah Pelanggan</Link>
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
