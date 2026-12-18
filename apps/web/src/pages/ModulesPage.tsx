import { Link } from 'react-router-dom';
import { Card } from '../components/ui/Card';
import { FiShoppingCart, FiPackage, FiDatabase, FiUsers, FiReceipt, FiBarChart, FiSettings, FiUserPlus } from '../icons';

const modules = [
  { name: 'Kasir (POS)', description: 'Buat transaksi, pilih pelanggan, dan cetak struk.', href: '/pos', icon: FiShoppingCart },
  { name: 'Produk & Kategori', description: 'Kelola katalog produk, harga, dan kategori.', href: '/products', icon: FiPackage },
  { name: 'Inventori', description: 'Pantau stok, tambah stok, dan lihat pergerakannya.', href: '/inventory', icon: FiDatabase },
  { name: 'Pelanggan', description: 'Simpan data pelanggan dan riwayat transaksinya.', href: '/customers', icon: FiUsers },
  { name: 'Shift & Transaksi', description: 'Buka/tutup shift serta tinjau riwayat penjualan.', href: '/shifts', icon: FiReceipt },
  { name: 'Laporan', description: 'Lihat penjualan, laba rugi, dan laporan stok.', href: '/reports', icon: FiBarChart },
  { name: 'Akses Pengguna', description: 'Tambah akun kasir, teknisi, atau admin.', href: '/settings', icon: FiUserPlus },
  { name: 'Pengaturan Toko', description: 'Atur struk, pajak, dan ambang stok rendah.', href: '/settings', icon: FiSettings },
];

export function ModulesPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Modul Aplikasi</h1>
        <p className="text-gray-600 mt-1">Akses cepat ke seluruh fitur Konteros</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {modules.map((module) => {
          const Icon = module.icon;
          return (
            <Link key={module.name} to={module.href} className="block group">
              <Card className="p-5 h-full transition-shadow group-hover:shadow-md group-hover:border-primary-300">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-primary-50 text-primary-600">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-semibold text-gray-900">{module.name}</h2>
                    <p className="text-sm text-gray-500 mt-1">{module.description}</p>
                    <span className="inline-block mt-3 text-sm font-medium text-primary-600">Buka modul &rarr;</span>
                  </div>
                </div>
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
