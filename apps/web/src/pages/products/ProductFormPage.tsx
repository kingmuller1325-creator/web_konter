import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Category, PaginatedResponse } from '../../types';
import toast from 'react-hot-toast';

const schema = z.object({
  sku: z.string().min(2, 'SKU minimal 2 karakter'),
  name: z.string().min(2, 'Nama minimal 2 karakter'),
  categoryId: z.string().optional(),
  unit: z.string().min(1, 'Satuan wajib diisi'),
  costPrice: z.coerce.number().min(0, 'Harga modal tidak boleh negatif'),
  sellPrice: z.coerce.number().min(0, 'Harga jual tidak boleh negatif'),
  stockQty: z.coerce.number().min(0, 'Stok tidak boleh negatif').optional(),
  minStock: z.coerce.number().min(0, 'Stok minimum tidak boleh negatif'),
  barcode: z.string().optional(),
  description: z.string().optional(),
  isDigital: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

type FormValues = z.infer<typeof schema>;

export function ProductFormPage() {
  const { id } = useParams();
  const isEdit = !!id;
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: categoriesRes } = useQuery({
    queryKey: ['categories', 'all'],
    queryFn: async () => {
      const res = await api.get<PaginatedResponse<Category>>('/categories?limit=100');
      return (res.data as any)?.data || [];
    },
  });
  const categories: Category[] = categoriesRes || [];

  const { data: productRes, isLoading: loadingProduct } = useQuery({
    queryKey: ['product', id],
    queryFn: async () => {
      const res = await api.get(`/products/${id}`);
      return res.data as any;
    },
    enabled: isEdit,
  });

  const { register, handleSubmit, reset, watch, formState: { errors, isSubmitting } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      sku: '', name: '', categoryId: '', unit: 'pcs', costPrice: 0, sellPrice: 0, stockQty: 0, minStock: 0,
      barcode: '', description: '', isDigital: false, isActive: true,
    },
  });

  useEffect(() => {
    if (productRes && isEdit) {
      reset({
        sku: productRes.sku || '',
        name: productRes.name || '',
        categoryId: productRes.categoryId || '',
        unit: productRes.unit || 'pcs',
        costPrice: Number(productRes.costPrice ?? 0),
        sellPrice: Number(productRes.sellPrice ?? 0),
        stockQty: Number(productRes.stockQty ?? 0),
        minStock: Number(productRes.minStock ?? 0),
        barcode: productRes.barcode || '',
        description: productRes.description || '',
        isDigital: !!productRes.isDigital,
        isActive: productRes.isActive !== false,
      });
    }
  }, [productRes, isEdit, reset]);

  const mutation = useMutation({
    mutationFn: async (values: FormValues) => {
      const payload: any = {
        sku: values.sku.trim(),
        name: values.name.trim(),
        categoryId: values.categoryId || undefined,
        unit: values.unit.trim() || 'pcs',
        costPrice: Number(values.costPrice),
        sellPrice: Number(values.sellPrice),
        minStock: Number(values.minStock),
        barcode: values.barcode?.trim() || undefined,
        description: values.description?.trim() || undefined,
        isDigital: !!values.isDigital,
      };
      if (!isEdit) {
        payload.stockQty = Number(values.stockQty ?? 0);
      } else {
        payload.isActive = !!values.isActive;
      }
      return isEdit ? api.put(`/products/${id}`, payload) : api.post('/products', payload);
    },
    onSuccess: (res) => {
      if (res.success) {
        toast.success(isEdit ? 'Produk berhasil diperbarui' : 'Produk berhasil ditambahkan');
        queryClient.invalidateQueries({ queryKey: ['products'] });
        navigate('/products');
      } else {
        toast.error(res.error?.message || 'Gagal menyimpan produk');
      }
    },
    onError: (e: any) => toast.error(e?.message || 'Gagal menyimpan produk'),
  });

  const onSubmit = (values: FormValues) => mutation.mutate(values);
  const isDigital = watch('isDigital');

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{isEdit ? 'Edit Produk' : 'Tambah Produk'}</h1>
          <p className="text-gray-600 mt-1">{isEdit ? 'Perbarui informasi produk' : 'Tambahkan produk baru'}</p>
        </div>
        <Button variant="secondary" onClick={() => navigate('/products')}>Kembali</Button>
      </div>

      <Card className="p-6">
        {isEdit && loadingProduct ? (
          <p className="text-gray-500">Memuat data produk...</p>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 max-w-3xl">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="label">SKU *</label>
                <Input {...register('sku')} error={errors.sku?.message} placeholder="Contoh: PULSA-TSEL-25" />
              </div>
              <div>
                <label className="label">Nama Produk *</label>
                <Input {...register('name')} error={errors.name?.message} placeholder="Nama produk" />
              </div>
              <div>
                <label className="label">Kategori</label>
                <select className="input" {...register('categoryId')}>
                  <option value="">(Tanpa kategori)</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Satuan</label>
                <Input {...register('unit')} error={errors.unit?.message} placeholder="pcs" />
              </div>
              <div>
                <label className="label">Harga Modal (Rp) *</label>
                <Input type="number" min={0} {...register('costPrice')} error={errors.costPrice?.message} />
              </div>
              <div>
                <label className="label">Harga Jual (Rp) *</label>
                <Input type="number" min={0} {...register('sellPrice')} error={errors.sellPrice?.message} />
              </div>
              {!isEdit && (
                <div>
                  <label className="label">Stok Awal</label>
                  <Input type="number" min={0} {...register('stockQty')} error={errors.stockQty?.message} disabled={isDigital} />
                  {isDigital && <p className="text-xs text-gray-500 mt-1">Produk digital tidak menggunakan stok fisik.</p>}
                </div>
              )}
              <div>
                <label className="label">Stok Minimum</label>
                <Input type="number" min={0} {...register('minStock')} error={errors.minStock?.message} />
              </div>
              <div>
                <label className="label">Barcode</label>
                <Input {...register('barcode')} error={errors.barcode?.message} placeholder="Opsional" />
              </div>
              <div className="flex items-center gap-6 pt-6">
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" className="h-4 w-4" {...register('isDigital')} />
                  <span>Produk digital</span>
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" className="h-4 w-4" {...register('isActive')} />
                  <span>Aktif</span>
                </label>
              </div>
            </div>
            <div>
              <label className="label">Deskripsi</label>
              <textarea className="input min-h-[90px]" {...register('description')} placeholder="Opsional" />
            </div>
            <div className="flex gap-2 pt-2">
              <Button type="submit" loading={isSubmitting || mutation.isPending}>{isEdit ? 'Simpan Perubahan' : 'Tambah Produk'}</Button>
              <Button type="button" variant="secondary" onClick={() => navigate('/products')}>Batal</Button>
            </div>
          </form>
        )}
      </Card>
    </div>
  );
}
