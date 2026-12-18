import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api';
import { Category, Customer, PaymentMethod, Product } from '../../types';
import { useCartStore } from '../../stores/cartStore';
import { useAuthStore } from '../../stores/authStore';
import { useSyncStore } from '../../stores/syncStore';
import { formatCurrency } from '../../utils/format';
import { FiSearch, FiShoppingCart, FiPlus, FiMinus, FiTrash } from '../../icons';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Modal } from '../../components/ui/Modal';
import { cacheCategories, cacheProducts, getCachedProducts, getCachedCategories, decrementCachedStock } from '../../offline/db';
import { ReceiptModal } from '../../components/pos/ReceiptModal';
import toast from 'react-hot-toast';

function normalizeProducts(raw: any): Product[] {
  const list = Array.isArray(raw) ? raw : Array.isArray(raw?.data) ? raw.data : [];
  return list
    .map((p: any) => ({
      ...p,
      costPrice: Number(p.costPrice ?? 0),
      sellPrice: Number(p.sellPrice ?? 0),
      stockQty: Number(p.stockQty ?? 0),
      minStock: Number(p.minStock ?? 0),
      isActive: p.isActive !== false,
      isDigital: !!p.isDigital,
    }))
    .filter((p: Product) => p.isActive);
}

function normalizeCategories(raw: any): Category[] {
  const list = Array.isArray(raw) ? raw : Array.isArray(raw?.data) ? raw.data : [];
  return list.filter((c: any) => c?.isActive !== false);
}

export function POSPage() {
  const { user } = useAuthStore();
  const { isOnline, addPendingTransaction, pendingCount } = useSyncStore();
  const queryClient = useQueryClient();
  const {
    items,
    addItem,
    removeItem,
    updateQty,
    customer,
    setCustomer,
    discount: cartDiscount,
    paymentMethod,
    setPaymentMethod,
    clearCart,
    getSubtotal,
    getTotal,
  } = useCartStore();

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showShiftModal, setShowShiftModal] = useState(false);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [receiptData, setReceiptData] = useState<any>(null);
  const [cashAmount, setCashAmount] = useState<string>('');
  const [openingCash, setOpeningCash] = useState<string>('0');
  const [openingNote, setOpeningNote] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isOpeningShift, setIsOpeningShift] = useState(false);
  const [currentShift, setCurrentShift] = useState<any>(null);

  useEffect(() => {
    const loadCached = async () => {
      const [cachedProducts, cachedCategories] = await Promise.all([getCachedProducts(), getCachedCategories()]);
      if (cachedProducts.length) setProducts(normalizeProducts(cachedProducts));
      if (cachedCategories.length) setCategories(normalizeCategories(cachedCategories));
    };
    loadCached().catch(() => undefined);
  }, []);

  const { data: posProductsRes } = useQuery({
    queryKey: ['products', 'pos'],
    queryFn: () => api.get<Product[]>('/products/pos'),
    staleTime: 1000 * 30,
    refetchOnWindowFocus: true,
  });

  useEffect(() => {
    if (posProductsRes?.success && posProductsRes.data) {
      const normalized = normalizeProducts(posProductsRes.data);
      if (normalized.length) {
        setProducts(normalized);
        cacheProducts(normalized).catch(() => undefined);
      }
    }
  }, [posProductsRes]);

  const { data: categoriesRes } = useQuery({
    queryKey: ['categories', 'active'],
    queryFn: () => api.get<Category[]>('/categories/active'),
    staleTime: 1000 * 60,
  });

  useEffect(() => {
    if (categoriesRes?.success && categoriesRes.data) {
      const normalized = normalizeCategories(categoriesRes.data);
      if (normalized.length) {
        setCategories(normalized);
        cacheCategories(normalized).catch(() => undefined);
      }
    }
  }, [categoriesRes]);

  const { data: customersRes } = useQuery({
    queryKey: ['customers', 'pos'],
    queryFn: () => api.get<any>('/customers?limit=100'),
    staleTime: 1000 * 60,
  });
  const customers: Customer[] = (customersRes?.success ? ((customersRes.data as any)?.data || []) : []) as Customer[];

  const { data: shiftRes, refetch: refetchShift } = useQuery({
    queryKey: ['shift', 'current'],
    queryFn: () => api.get('/shifts/current'),
    staleTime: 1000 * 15,
  });

  useEffect(() => {
    if (shiftRes?.success) {
      setCurrentShift(shiftRes.data ?? null);
    }
  }, [shiftRes]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((product) => {
      const matchesSearch =
        !q ||
        product.name.toLowerCase().includes(q) ||
        (product.sku || '').toLowerCase().includes(q) ||
        (product.barcode || '').toLowerCase().includes(q);
      const matchesCategory = selectedCategory === 'all' || product.categoryId === selectedCategory;
      return matchesSearch && matchesCategory && product.isActive;
    });
  }, [products, search, selectedCategory]);

  const subtotal = getSubtotal();
  const total = getTotal();

  const handleAddToCart = (product: Product) => {
    if (!product.isDigital && product.stockQty <= 0) {
      toast.error('Stok produk habis');
      return;
    }
    const existing = items.find((i) => i.product.id === product.id);
    const nextQty = (existing?.qty || 0) + 1;
    if (!product.isDigital && nextQty > product.stockQty) {
      toast.error(`Stok tidak cukup (tersisa ${product.stockQty})`);
      return;
    }
    addItem(product);
  };

  const handleUpdateQty = (productId: string, nextQty: number) => {
    const item = items.find((i) => i.product.id === productId);
    if (!item) return;
    if (nextQty > item.qty && !item.product.isDigital && nextQty > item.product.stockQty) {
      toast.error(`Stok tidak cukup (tersisa ${item.product.stockQty})`);
      return;
    }
    updateQty(productId, nextQty);
  };

  const openShift = async () => {
    const amount = Number(openingCash);
    if (Number.isNaN(amount) || amount < 0) {
      toast.error('Kas awal tidak valid');
      return;
    }
    setIsOpeningShift(true);
    try {
      const response = await api.post('/shifts/open', { openingCash: amount, notes: openingNote || undefined });
      if (response.success && response.data) {
        setCurrentShift(response.data);
        setShowShiftModal(false);
        toast.success('Shift berhasil dibuka');
        refetchShift();
      } else {
        toast.error(response.error?.message || 'Gagal membuka shift');
      }
    } catch (error: any) {
      toast.error(error?.message || 'Gagal membuka shift');
    } finally {
      setIsOpeningShift(false);
    }
  };

  const processPayment = async () => {
    if (items.length === 0) {
      toast.error('Keranjang kosong');
      return;
    }
    if (!currentShift && isOnline) {
      setShowShiftModal(true);
      return;
    }
    if (paymentMethod === 'CASH') {
      const cash = Number(cashAmount);
      if (Number.isNaN(cash) || cash < total) {
        toast.error('Jumlah tunai tidak mencukupi');
        return;
      }
    }
    setShowPaymentModal(true);
  };

  const completeTransaction = async () => {
    if (items.length === 0) return;
    if (paymentMethod === 'CASH') {
      const cash = Number(cashAmount);
      if (Number.isNaN(cash) || cash < total) {
        toast.error('Jumlah tunai tidak mencukupi');
        return;
      }
    }
    setIsProcessing(true);
    try {
      const clientTxnId = crypto.randomUUID ? crypto.randomUUID() : 'txn_' + Date.now() + '_' + Math.random().toString(36).slice(2, 9);
      const cashReceived = paymentMethod === 'CASH' ? Number(cashAmount) : undefined;
      const payments = [{ method: paymentMethod as PaymentMethod, amount: total, reference: undefined as string | undefined }];

      const payload: any = {
        clientTxnId,
        items: items.map((item) => ({
          productId: item.product.id,
          qty: item.qty,
          unitPrice: item.product.sellPrice,
          discount: item.discount || 0,
        })),
        payments,
        discount: cartDiscount || 0,
        note: '',
        paymentMethod,
        createdAt: new Date().toISOString(),
        customerId: customer?.id,
        shiftId: currentShift?.id,
      };

      const receipt: any = {
        outletName: user?.outlet?.name || 'Konteros',
        outletAddress: user?.outlet?.address,
        outletPhone: user?.outlet?.phone,
        cashierName: user?.name || '',
        customerName: customer?.name,
        clientTxnId,
        createdAt: new Date().toISOString(),
        items: items.map((item) => ({
          name: item.product.name,
          sku: item.product.sku,
          qty: item.qty,
          unitPrice: item.product.sellPrice,
          discount: item.discount || 0,
          subtotal: item.product.sellPrice * item.qty - (item.discount || 0),
        })),
        subtotal,
        discount: cartDiscount || 0,
        total,
        paymentMethod,
        payments,
        cashReceived,
        change: cashReceived !== undefined ? Math.max(0, cashReceived - total) : undefined,
        isOffline: !isOnline,
      };

      if (isOnline && currentShift) {
        const response = await api.post('/transactions', payload);
        if (response.success && response.data) {
          await decrementCachedStock(items.map((i) => ({ productId: i.product.id, qty: i.qty })));
          setReceiptData({ ...receipt, invoiceNumber: (response.data as any)?.invoiceNumber || (response.data as any)?.id });
          clearCart();
          setShowPaymentModal(false);
          setCashAmount('');
          setShowReceiptModal(true);
          toast.success('Transaksi berhasil');
          queryClient.invalidateQueries({ queryKey: ['products'] });
          queryClient.invalidateQueries({ queryKey: ['transactions'] });
          queryClient.invalidateQueries({ queryKey: ['shift', 'current'] });
          // refresh local product list
          const refreshed = await api.get<Product[]>('/products/pos');
          if (refreshed.success && refreshed.data) {
            const normalized = normalizeProducts(refreshed.data);
            setProducts(normalized);
            cacheProducts(normalized).catch(() => undefined);
          }
        } else {
          throw new Error(response.error?.message || 'Gagal memproses transaksi');
        }
      } else {
        await addPendingTransaction({ payload, receipt } as any);
        await decrementCachedStock(items.map((i) => ({ productId: i.product.id, qty: i.qty })));
        // update local state stock
        setProducts((prev) => prev.map((p) => {
          const item = items.find((i) => i.product.id === p.id);
          if (!item || p.isDigital) return p;
          return { ...p, stockQty: Math.max(0, p.stockQty - item.qty) };
        }));
        setReceiptData(receipt);
        clearCart();
        setShowPaymentModal(false);
        setCashAmount('');
        setShowReceiptModal(true);
        toast.success('Transaksi disimpan offline, akan disinkronkan saat online');
      }
    } catch (error: any) {
      toast.error(error?.message || 'Gagal memproses transaksi');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="h-[calc(100vh-8rem)] flex flex-col lg:flex-row gap-4">
      <div className="flex-1 flex flex-col min-h-0">
        <Card className="p-4 mb-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <Input
              placeholder="Cari produk (nama/SKU/barcode)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              leftIcon={<FiSearch className="w-4 h-4" />}
              className="flex-1"
            />
            <select value={selectedCategory} onChange={(e) => setSelectedCategory(e.target.value)} className="input w-full sm:w-48">
              <option value="all">Semua Kategori</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>{cat.name}</option>
              ))}
            </select>
          </div>
        </Card>

        <Card className="flex-1 overflow-auto p-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {filteredProducts.map((product) => (
              <button
                key={product.id}
                onClick={() => handleAddToCart(product)}
                disabled={!product.isDigital && product.stockQty <= 0}
                className={`p-3 border rounded-lg text-left hover:border-primary-500 hover:bg-primary-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${!product.isDigital && product.stockQty <= 0 ? 'bg-gray-50' : 'bg-white'}`}
              >
                <div className="font-medium text-gray-900 text-sm mb-1 line-clamp-2">{product.name}</div>
                <div className="text-xs text-gray-500 mb-2">{product.sku}</div>
                <div className="flex items-center justify-between gap-2">
                  <div className="text-primary-600 font-semibold text-sm">{formatCurrency(product.sellPrice)}</div>
                  {!product.isDigital && (
                    <div className={`text-xs ${product.stockQty <= product.minStock ? 'text-warning-600' : 'text-gray-500'}`}>
                      Stok: {product.stockQty}
                    </div>
                  )}
                </div>
              </button>
            ))}
          </div>
          {filteredProducts.length === 0 && (
            <div className="text-center py-10 text-gray-500">
              <p className="font-medium">Tidak ada produk ditemukan</p>
              <p className="text-sm mt-1">Coba ubah kata kunci/filter, atau pastikan produk aktif tersedia.</p>
            </div>
          )}
        </Card>
      </div>

      <div className="w-full lg:w-96 flex flex-col">
        <Card className="flex-1 flex flex-col min-h-0">
          <div className="p-4 border-b border-gray-200">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                <FiShoppingCart className="w-5 h-5" />
                Keranjang
              </h2>
              {items.length > 0 && (
                <button onClick={clearCart} className="text-sm text-danger-600 hover:text-danger-700">Kosongkan</button>
              )}
            </div>
            <div className="flex items-center justify-between text-xs text-gray-500">
              <span>{items.length} item</span>
              {currentShift ? (
                <span className="text-success-600">Shift aktif</span>
              ) : (
                <button className="text-warning-600 underline" onClick={() => setShowShiftModal(true)}>Belum buka shift</button>
              )}
            </div>
            <div className="mt-3">
              <label className="text-xs text-gray-500">Pelanggan (opsional)</label>
              <select
                className="input mt-1 text-sm"
                value={customer?.id || ''}
                onChange={(e) => {
                  const c = customers.find((x) => x.id === e.target.value);
                  setCustomer(c);
                }}
              >
                <option value="">Umum (tanpa pelanggan)</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}{c.phone ? ` (${c.phone})` : ''}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex-1 overflow-auto p-4 space-y-3">
            {items.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                <FiShoppingCart className="w-12 h-12 mx-auto text-gray-300 mb-2" />
                <p>Keranjang kosong</p>
              </div>
            ) : (
              items.map((item) => (
                <div key={item.product.id} className="border border-gray-200 rounded-lg p-3">
                  <div className="flex justify-between mb-2 gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-gray-900 text-sm truncate">{item.product.name}</p>
                      <p className="text-xs text-gray-500">{formatCurrency(item.product.sellPrice)}</p>
                    </div>
                    <button onClick={() => removeItem(item.product.id)} className="text-danger-600" aria-label="Hapus item">
                      <FiTrash className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <button onClick={() => handleUpdateQty(item.product.id, item.qty - 1)} className="p-1 rounded bg-gray-100 hover:bg-gray-200" aria-label="Kurangi qty">
                        <FiMinus className="w-3 h-3" />
                      </button>
                      <span className="w-8 text-center text-sm">{item.qty}</span>
                      <button onClick={() => handleUpdateQty(item.product.id, item.qty + 1)} className="p-1 rounded bg-gray-100 hover:bg-gray-200" aria-label="Tambah qty">
                        <FiPlus className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="text-sm font-medium text-gray-900">
                      {formatCurrency(item.product.sellPrice * item.qty - (item.discount || 0))}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="p-4 border-t border-gray-200 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Subtotal</span>
              <span className="font-medium">{formatCurrency(subtotal)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Diskon</span>
              <span className="font-medium">{formatCurrency(cartDiscount || 0)}</span>
            </div>
            <div className="flex justify-between text-lg font-semibold pt-2 border-t border-gray-200">
              <span>Total</span>
              <span className="text-primary-600">{formatCurrency(total)}</span>
            </div>
            <Button onClick={processPayment} className="w-full" disabled={items.length === 0 || isProcessing}>
              Bayar ({formatCurrency(total)})
            </Button>
            {!isOnline && <p className="text-xs text-warning-600 text-center">Mode offline - transaksi akan disinkronkan</p>}
            {pendingCount > 0 && <p className="text-xs text-gray-500 text-center">{pendingCount} transaksi menunggu sinkronisasi</p>}
          </div>
        </Card>
      </div>

      <Modal isOpen={showPaymentModal} onClose={() => setShowPaymentModal(false)} title="Pembayaran" size="md">
        <div className="space-y-4">
          <div className="p-4 bg-gray-50 rounded-lg">
            <div className="flex justify-between mb-2">
              <span className="text-gray-600">Total Tagihan</span>
              <span className="text-xl font-semibold text-gray-900">{formatCurrency(total)}</span>
            </div>
          </div>

          <div>
            <label className="label">Metode Pembayaran</label>
            <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as any)} className="input">
              <option value="CASH">Tunai</option>
              <option value="QRIS">QRIS</option>
              <option value="TRANSFER">Transfer</option>
              <option value="EWALLET">E-Wallet</option>
            </select>
          </div>

          {paymentMethod === 'CASH' && (
            <div className="space-y-2">
              <label className="label">Jumlah Tunai</label>
              <Input type="number" value={cashAmount} onChange={(e) => setCashAmount(e.target.value)} placeholder="Masukkan jumlah tunai" min={0} />
              <div className="flex flex-wrap gap-2">
                {[total, 50000, 100000].filter((v, i, arr) => v > 0 && arr.indexOf(v) === i).map((v) => (
                  <button key={v} type="button" className="btn-secondary btn-sm" onClick={() => setCashAmount(String(v))}>
                    {formatCurrency(v)}
                  </button>
                ))}
              </div>
              {cashAmount && Number(cashAmount) >= total && (
                <p className="text-sm text-success-600">Kembalian: {formatCurrency(Number(cashAmount) - total)}</p>
              )}
              {cashAmount && Number(cashAmount) < total && (
                <p className="text-sm text-danger-600">Uang kurang {formatCurrency(total - Number(cashAmount))}</p>
              )}
            </div>
          )}

          {paymentMethod !== 'CASH' && (
            <p className="text-sm text-gray-500">Pastikan pembayaran {paymentMethod === 'QRIS' ? 'QRIS' : paymentMethod === 'TRANSFER' ? 'transfer' : 'e-wallet'} sudah diterima sebelum menyelesaikan transaksi.</p>
          )}

          <div className="flex gap-2 pt-4">
            <Button onClick={completeTransaction} className="flex-1" loading={isProcessing} disabled={isProcessing || (paymentMethod === 'CASH' && Number(cashAmount) < total)}>
              Selesaikan Transaksi
            </Button>
            <Button variant="secondary" onClick={() => setShowPaymentModal(false)}>Batal</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={showShiftModal} onClose={() => setShowShiftModal(false)} title="Buka Shift" size="sm">
        <div className="space-y-4">
          <p className="text-gray-600">Sebelum transaksi, buka shift terlebih dahulu.</p>
          <div>
            <label className="label">Kas Awal</label>
            <Input type="number" value={openingCash} onChange={(e) => setOpeningCash(e.target.value)} min={0} placeholder="Contoh: 100000" />
          </div>
          <div>
            <label className="label">Catatan (opsional)</label>
            <Input value={openingNote} onChange={(e) => setOpeningNote(e.target.value)} placeholder="Shift pagi" />
          </div>
          <div className="flex gap-2">
            <Button onClick={openShift} className="flex-1" loading={isOpeningShift}>Buka Shift</Button>
            <Button variant="secondary" onClick={() => setShowShiftModal(false)}>Batal</Button>
          </div>
        </div>
      </Modal>

      <ReceiptModal
        isOpen={showReceiptModal}
        onClose={() => setShowReceiptModal(false)}
        data={receiptData}
        onPrint={() => window.print()}
      />
    </div>
  );
}
