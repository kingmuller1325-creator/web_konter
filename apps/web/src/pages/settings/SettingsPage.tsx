import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';

import { api, getApiErrorMessage } from '../../services/api';
import { useAuthStore } from '../../stores/authStore';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { TableSkeleton } from '../../components/ui/Skeleton';
import { Role, User } from '../../types';
import {
  FiUserPlus,
  FiUsers,
  FiEye,
  FiEyeOff,
  FiTrash,
  FiCheckCircle,
  FiXCircle,
  FiAlertCircle,
  FiEdit,
  FiRefreshCw,
  FiSettings,
} from '../../icons';

const userSchema = z.object({
  name: z.string().min(2, 'Nama minimal 2 karakter'),
  email: z.string().email('Email tidak valid'),
  password: z.string().optional(),
  role: z.enum(['ADMIN', 'CASHIER', 'TECHNICIAN']),
});

type UserForm = z.infer<typeof userSchema>;

const storeSettingsSchema = z.object({
  receipt_header: z.string().max(100, 'Maksimal 100 karakter'),
  receipt_subheader: z.string().max(100, 'Maksimal 100 karakter'),
  receipt_footer: z.string().max(100, 'Maksimal 100 karakter'),
  tax_rate: z.coerce.number().min(0, 'Tidak boleh negatif').max(100, 'Maksimal 100'),
  low_stock_threshold: z.coerce.number().int('Harus bilangan bulat').min(0, 'Tidak boleh negatif'),
  auto_print_receipt: z.boolean(),
});

type StoreSettingsForm = z.infer<typeof storeSettingsSchema>;

const settingKeys = [
  'receipt_header', 'receipt_subheader', 'receipt_footer',
  'tax_rate', 'low_stock_threshold', 'auto_print_receipt',
];

const roleLabels: Record<Role, string> = {
  ADMIN: 'Admin',
  CASHIER: 'Kasir',
  TECHNICIAN: 'Teknisi',
};

const roleBadgeClass: Record<Role, string> = {
  ADMIN: 'badge-primary',
  CASHIER: 'badge-success',
  TECHNICIAN: 'badge-warning',
};

async function fetchUsers(search: string) {
  const res = await api.get<any>(`/users?limit=100${search ? `&search=${encodeURIComponent(search)}` : ''}`);
  if (!res.success) {
    throw new Error(res.error?.message || 'Gagal memuat data pengguna');
  }
  return (res.data as any)?.data || [];
}

export function SettingsPage() {
  const { user } = useAuthStore();
  const queryClient = useQueryClient();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<User | null>(null);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [userSearch, setUserSearch] = useState('');
  const [activeTab, setActiveTab] = useState<'pengguna' | 'toko'>('pengguna');

  const isAdmin = user?.role === 'ADMIN';

  const {
    data: users = [],
    isLoading,
    isError,
    error,
  } = useQuery<User[]>({
    queryKey: ['users', userSearch],
    queryFn: () => fetchUsers(userSearch),
    enabled: isAdmin && activeTab === 'pengguna',
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
    setError,
  } = useForm<UserForm>({
    resolver: zodResolver(userSchema),
    defaultValues: {
      name: '',
      email: '',
      password: '',
      role: 'CASHIER',
    },
  });

  useEffect(() => {
    if (isModalOpen) {
      reset({
        name: editingUser?.name || '',
        email: editingUser?.email || '',
        password: '',
        role: editingUser?.role || 'CASHIER',
      });
      setShowPassword(false);
    }
  }, [isModalOpen, editingUser, reset]);

  const {
    register: registerSettings,
    handleSubmit: handleSubmitSettings,
    reset: resetSettings,
    formState: { errors: settingsErrors, isSubmitting: savingSettings },
  } = useForm<StoreSettingsForm>({
    resolver: zodResolver(storeSettingsSchema),
    defaultValues: {
      receipt_header: '', receipt_subheader: '', receipt_footer: '',
      tax_rate: 0, low_stock_threshold: 5, auto_print_receipt: false,
    },
  });

  const { data: storeSettings } = useQuery({
    queryKey: ['settings'],
    queryFn: async () => {
      const res = await api.get<Record<string, any>>('/settings');
      if (!res.success) throw new Error(res.error?.message || 'Gagal memuat pengaturan');
      return res.data || {};
    },
    enabled: isAdmin && activeTab === 'toko',
  });

  useEffect(() => {
    if (storeSettings) {
      resetSettings({
        receipt_header: String(storeSettings.receipt_header ?? ''),
        receipt_subheader: String(storeSettings.receipt_subheader ?? ''),
        receipt_footer: String(storeSettings.receipt_footer ?? ''),
        tax_rate: Number(storeSettings.tax_rate ?? 0),
        low_stock_threshold: Number(storeSettings.low_stock_threshold ?? 5),
        auto_print_receipt: storeSettings.auto_print_receipt === true || storeSettings.auto_print_receipt === 'true',
      });
    }
  }, [storeSettings, resetSettings]);

  const createMutation = useMutation({
    mutationFn: async (values: UserForm) => {
      const payload: any = {
        name: values.name.trim(),
        email: values.email.trim(),
        role: values.role,
      };
      if (values.password?.trim()) payload.password = values.password.trim();
      const res = editingUser
        ? await api.put<User>(`/users/${editingUser.id}`, payload)
        : await api.post<User>('/users', payload);
      if (!res.success) {
        throw new Error(res.error?.message || 'Gagal menyimpan pengguna');
      }
      return res.data;
    },
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      setIsModalOpen(false);
      setEditingUser(null);
      toast.success(`Pengguna ${saved?.name ?? ''} berhasil ${editingUser ? 'diperbarui' : 'ditambahkan'}`);
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err));
    },
  });

  const toggleMutation = useMutation({
    mutationFn: async (target: User) => {
      const res = await api.put<{ id: string; isActive: boolean }>(
        `/users/${target.id}/toggle-status`,
      );
      if (!res.success) {
        throw new Error(res.error?.message || 'Gagal mengubah status pengguna');
      }
      return res.data;
    },
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      toast.success(updated?.isActive ? 'Pengguna diaktifkan' : 'Pengguna dinonaktifkan');
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (target: User) => {
      const res = await api.delete<{ message: string }>(`/users/${target.id}`);
      if (!res.success) {
        throw new Error(res.error?.message || 'Gagal menghapus pengguna');
      }
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      setConfirmDelete(null);
      toast.success('Pengguna berhasil dihapus');
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err));
    },
  });

  const settingsMutation = useMutation({
    mutationFn: async (values: StoreSettingsForm) => {
      const res = await api.put('/settings', { settings: values });
      if (!res.success) throw new Error(res.error?.message || 'Gagal menyimpan pengaturan');
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['settings'] });
      toast.success('Pengaturan berhasil disimpan');
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const resetMutation = useMutation({
    mutationFn: async () => {
      const res = await api.put('/settings/reset', { keys: settingKeys });
      if (!res.success) throw new Error(res.error?.message || 'Gagal mereset pengaturan');
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['settings'] });
      resetSettings({
        receipt_header: '', receipt_subheader: '', receipt_footer: '',
        tax_rate: 0, low_stock_threshold: 5, auto_print_receipt: false,
      });
      toast.success('Pengaturan berhasil direset');
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  const onSubmit = (values: UserForm) => {
    if (!editingUser && (!values.password || values.password.trim().length < 6)) {
      setError('password', { message: 'Password minimal 6 karakter' });
      return;
    }
    createMutation.mutate(values);
  };

  const openCreateUser = () => {
    setEditingUser(null);
    setIsModalOpen(true);
  };

  const openEditUser = (target: User) => {
    setEditingUser(target);
    setIsModalOpen(true);
  };

  if (!isAdmin) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Pengaturan</h1>
          <p className="text-gray-600 mt-1">Pengaturan toko dan aplikasi</p>
        </div>
        <Card className="p-6">
          <div className="flex items-start gap-2 text-sm text-warning-800">
            <FiAlertCircle className="w-5 h-5 flex-shrink-0" />
            <p>Hanya admin yang dapat membuka halaman pengaturan.</p>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Pengaturan</h1>
          <p className="text-gray-600 mt-1">Kelola akun pengguna dan pengaturan toko</p>
        </div>
        {activeTab === 'pengguna' && (
          <Button onClick={openCreateUser}>
            <FiUserPlus className="w-4 h-4" />
            Tambah Pengguna
          </Button>
        )}
      </div>

      <div className="flex gap-2 border-b border-gray-200 overflow-x-auto">
        <button type="button" onClick={() => setActiveTab('pengguna')}
          className={`px-4 py-2 text-sm font-medium whitespace-nowrap border-b-2 -mb-px ${activeTab === 'pengguna' ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
          Akses Pengguna
        </button>
        <button type="button" onClick={() => setActiveTab('toko')}
          className={`flex items-center gap-2 px-4 py-2 text-sm font-medium whitespace-nowrap border-b-2 -mb-px ${activeTab === 'toko' ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
          <FiSettings className="w-4 h-4" />
          Pengaturan Toko
        </button>
      </div>

      {activeTab === 'pengguna' && <Card>
        <div className="card-header flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FiUsers className="w-5 h-5 text-gray-500" />
            <h2 className="text-lg font-semibold text-gray-900">Pengguna</h2>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <input
              className="input md:w-56"
              placeholder="Cari nama / email..."
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
            />
            <span className="badge badge-gray">{users.length} akun</span>
          </div>
        </div>

        <div className="card-body p-0">
          {isLoading ? (
            <TableSkeleton rows={5} columns={5} />
          ) : isError ? (
            <div className="empty-state h-48">
              <p className="empty-state-title">Gagal memuat pengguna</p>
              <p className="empty-state-description">{getApiErrorMessage(error)}</p>
            </div>
          ) : users.length > 0 ? (
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>Nama</th>
                    <th>Email</th>
                    <th>Peran</th>
                    <th>Status</th>
                    <th className="text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((item) => {
                    const isSelf = item.id === user?.id;
                    return (
                      <tr key={item.id}>
                        <td className="font-medium">
                          {item.name}
                          {isSelf && (
                            <span className="ml-2 text-xs text-gray-400">(Anda)</span>
                          )}
                        </td>
                        <td>{item.email}</td>
                        <td>
                          <span className={`badge ${roleBadgeClass[item.role]}`}>
                            {roleLabels[item.role]}
                          </span>
                        </td>
                        <td>
                          {item.isActive ? (
                            <span className="inline-flex items-center gap-1 text-sm text-success-700">
                              <FiCheckCircle className="w-4 h-4" />
                              Aktif
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-sm text-gray-500">
                              <FiXCircle className="w-4 h-4" />
                              Nonaktif
                            </span>
                          )}
                        </td>
                        <td>
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openEditUser(item)}
                              title="Ubah pengguna"
                            >
                              <FiEdit className="w-4 h-4" />
                            </Button>
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={isSelf || toggleMutation.isPending}
                              onClick={() => toggleMutation.mutate(item)}
                              title={isSelf ? 'Tidak dapat menonaktifkan akun sendiri' : undefined}
                            >
                              {item.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                            </Button>
                            <Button
                              variant="danger"
                              size="sm"
                              disabled={isSelf}
                              onClick={() => setConfirmDelete(item)}
                              title={isSelf ? 'Tidak dapat menghapus akun sendiri' : undefined}
                            >
                              <FiTrash className="w-4 h-4" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-state h-48">
              <p className="empty-state-title">Belum ada pengguna</p>
              <p className="empty-state-description">Tambahkan pengguna pertama Anda</p>
              <Button className="mt-2" onClick={openCreateUser}>
                <FiUserPlus className="w-4 h-4" />
                Tambah Pengguna
              </Button>
            </div>
          )}
        </div>
      </Card>}

      {activeTab === 'toko' && (
        <div className="space-y-6">
          <Card className="p-6">
            <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">Pengaturan Struk & Toko</h2>
                <p className="text-sm text-gray-500 mt-1">Pengaturan ini berlaku untuk seluruh transaksi di outlet Anda.</p>
              </div>
              <Button variant="secondary" size="sm" loading={resetMutation.isPending}
                onClick={() => { if (confirm('Reset pengaturan ke nilai awal?')) resetMutation.mutate(); }}>
                <FiRefreshCw className="w-4 h-4" />
                Reset
              </Button>
            </div>
            <form onSubmit={handleSubmitSettings((values) => settingsMutation.mutate(values))} className="space-y-4 max-w-2xl" noValidate>
              <Input {...registerSettings('receipt_header')} label="Header Struk" placeholder="Nama toko" error={settingsErrors.receipt_header?.message} />
              <Input {...registerSettings('receipt_subheader')} label="Subheader Struk" placeholder="Alamat / slogan" error={settingsErrors.receipt_subheader?.message} />
              <Input {...registerSettings('receipt_footer')} label="Footer Struk" placeholder="Terima kasih..." error={settingsErrors.receipt_footer?.message} />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input {...registerSettings('tax_rate')} label="Pajak (%)" type="number" min={0} max={100} step="0.1" error={settingsErrors.tax_rate?.message} />
                <Input {...registerSettings('low_stock_threshold')} label="Ambang Stok Rendah" type="number" min={0} step={1} error={settingsErrors.low_stock_threshold?.message} />
              </div>
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input type="checkbox" className="h-4 w-4" {...registerSettings('auto_print_receipt')} />
                Cetak struk otomatis setelah transaksi
              </label>
              <div className="flex gap-2 pt-2">
                <Button type="submit" loading={savingSettings || settingsMutation.isPending}>Simpan Pengaturan</Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Create/edit user modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingUser ? 'Ubah Pengguna' : 'Tambah Pengguna'}
        description={editingUser ? 'Perbarui data akun. Kosongkan password untuk tetap menggunakan password lama.' : 'Akun baru langsung dapat digunakan untuk masuk ke aplikasi.'}
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <Input
            {...register('name')}
            label="Nama Lengkap"
            placeholder="Nama pengguna"
            autoComplete="name"
            error={errors.name?.message}
            disabled={createMutation.isPending}
          />
          <Input
            {...register('email')}
            label="Email"
            type="email"
            placeholder="pengguna@domain.com"
            autoComplete="off"
            error={errors.email?.message}
            disabled={createMutation.isPending}
          />
          <Input
            {...register('password')}
            label={editingUser ? 'Password Baru (opsional)' : 'Password'}
            type={showPassword ? 'text' : 'password'}
            placeholder={editingUser ? 'Kosongkan jika tidak diubah' : 'Minimal 6 karakter'}
            autoComplete="new-password"
            error={errors.password?.message}
            disabled={createMutation.isPending}
            rightIcon={
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="pointer-events-auto p-2 rounded text-gray-400 hover:text-gray-600 focus:outline-none focus:ring-2 focus:ring-primary-500"
                aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                aria-pressed={showPassword}
              >
                {showPassword ? <FiEyeOff className="w-5 h-5" /> : <FiEye className="w-5 h-5" />}
              </button>
            }
          />
          <div>
            <label htmlFor="role" className="label">
              Peran
            </label>
            <select
              id="role"
              className="input"
              {...register('role')}
              disabled={createMutation.isPending}
            >
              <option value="CASHIER">Kasir</option>
              <option value="TECHNICIAN">Teknisi</option>
              <option value="ADMIN">Admin</option>
            </select>
            {errors.role && (
              <p className="mt-1 text-sm text-danger-600" role="alert">
                {errors.role.message}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setIsModalOpen(false)}
              disabled={createMutation.isPending}
            >
              Batal
            </Button>
            <Button type="submit" loading={createMutation.isPending}>
              Simpan
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete confirmation modal */}
      <Modal
        isOpen={confirmDelete !== null}
        onClose={() => setConfirmDelete(null)}
        title="Hapus Pengguna"
        size="sm"
      >
        <p className="text-sm text-gray-600">
          Yakin ingin menghapus <span className="font-medium">{confirmDelete?.name}</span>? Tindakan
          ini tidak dapat dibatalkan.
        </p>
        <div className="flex items-center justify-end gap-3 pt-6">
          <Button
            variant="secondary"
            onClick={() => setConfirmDelete(null)}
            disabled={deleteMutation.isPending}
          >
            Batal
          </Button>
          <Button
            variant="danger"
            loading={deleteMutation.isPending}
            onClick={() => confirmDelete && deleteMutation.mutate(confirmDelete)}
          >
            Hapus
          </Button>
        </div>
      </Modal>
    </div>
  );
}
