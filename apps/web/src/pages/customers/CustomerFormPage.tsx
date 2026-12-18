import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import toast from 'react-hot-toast';

const schema = z.object({
  name: z.string().min(2, 'Nama minimal 2 karakter'),
  phone: z.string().optional(),
  email: z.string().email('Email tidak valid').optional().or(z.literal('')),
  address: z.string().optional(),
  notes: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

export function CustomerFormPage() {
  const { id } = useParams();
  const isEdit = !!id;
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: customerRes, isLoading } = useQuery({
    queryKey: ['customer', id],
    queryFn: async () => { const res = await api.get(`/customers/${id}`); return res.data as any; },
    enabled: isEdit,
  });

  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', phone: '', email: '', address: '', notes: '' },
  });

  useEffect(() => {
    if (customerRes && isEdit) {
      reset({
        name: customerRes.name || '',
        phone: customerRes.phone || '',
        email: customerRes.email || '',
        address: customerRes.address || '',
        notes: customerRes.notes || '',
      });
    }
  }, [customerRes, isEdit, reset]);

  const mutation = useMutation({
    mutationFn: async (values: FormValues) => {
      const payload: any = {
        name: values.name.trim(),
        phone: values.phone?.trim() || undefined,
        email: values.email?.trim() || undefined,
        address: values.address?.trim() || undefined,
        notes: values.notes?.trim() || undefined,
      };
      return isEdit ? api.put(`/customers/${id}`, payload) : api.post('/customers', payload);
    },
    onSuccess: (res) => {
      if (res.success) {
        toast.success(isEdit ? 'Pelanggan diperbarui' : 'Pelanggan ditambahkan');
        queryClient.invalidateQueries({ queryKey: ['customers'] });
        navigate('/customers');
      } else {
        toast.error(res.error?.message || 'Gagal menyimpan pelanggan');
      }
    },
    onError: (e: any) => toast.error(e?.message || 'Gagal menyimpan pelanggan'),
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{isEdit ? 'Edit Pelanggan' : 'Tambah Pelanggan'}</h1>
          <p className="text-gray-600 mt-1">{isEdit ? 'Perbarui data pelanggan' : 'Tambahkan pelanggan baru'}</p>
        </div>
        <Button variant="secondary" onClick={() => navigate('/customers')}>Kembali</Button>
      </div>
      <Card className="p-6">
        {isEdit && isLoading ? <p className="text-gray-500">Memuat...</p> : (
          <form onSubmit={handleSubmit((v) => mutation.mutate(v))} className="space-y-4 max-w-2xl">
            <div>
              <label className="label">Nama *</label>
              <Input {...register('name')} error={errors.name?.message} placeholder="Nama pelanggan" />
            </div>
            <div>
              <label className="label">No. Telepon</label>
              <Input {...register('phone')} error={errors.phone?.message} placeholder="08xxxxxxxxxx" />
            </div>
            <div>
              <label className="label">Email</label>
              <Input {...register('email')} error={errors.email?.message} placeholder="email@contoh.com" />
            </div>
            <div>
              <label className="label">Alamat</label>
              <textarea className="input min-h-[80px]" {...register('address')} placeholder="Alamat (opsional)" />
            </div>
            <div>
              <label className="label">Catatan</label>
              <textarea className="input min-h-[80px]" {...register('notes')} placeholder="Catatan (opsional)" />
            </div>
            <div className="flex gap-2">
              <Button type="submit" loading={isSubmitting || mutation.isPending}>{isEdit ? 'Simpan Perubahan' : 'Tambah Pelanggan'}</Button>
              <Button type="button" variant="secondary" onClick={() => navigate('/customers')}>Batal</Button>
            </div>
          </form>
        )}
      </Card>
    </div>
  );
}
