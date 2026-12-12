import fs from 'node:fs';
import path from 'node:path';
import * as XLSX from 'xlsx';
import type { DemoDatasetMeta } from '../shared/types.ts';

export const DEMO_DATASETS: DemoDatasetMeta[] = [
  {
    id: 'expenses',
    title: 'Pengeluaran Proyek Lanskap',
    domain: 'Arus Kas & Biaya',
    description:
      '449 catatan pengeluaran material, operasional, transportasi, dan biaya lain lintas proyek P001–P010.',
    fileName: 'expenses_d29b086c.csv',
    format: 'csv',
    highlights: '449 baris · 8 kolom · Dimensi tanggal & kategori lengkap',
  },
  {
    id: 'cashflow',
    title: 'Arus Kas Operasional Bulanan',
    domain: 'Arus Kas',
    description:
      'Catatan pemasukan dan pengeluaran operasional lengkap dengan tipe arus, kategori, nominal, dan saldo berjalan.',
    fileName: 'arus_kas_operasional.csv',
    format: 'csv',
    highlights: '18 baris · 6 kolom · Pemasukan vs Pengeluaran',
  },
  {
    id: 'projects',
    title: 'Portofolio Proyek & Nilai Kontrak',
    domain: 'Manajemen Proyek',
    description:
      'Ringkasan 10 proyek lanskap beserta nilai kontrak, modal awal, retensi, dan durasi garansi.',
    fileName: 'projects_80d0330a.csv',
    format: 'csv',
    highlights: '10 baris · 12 kolom · Menguji kehati-hatian sampel kecil',
  },
  {
    id: 'payroll',
    title: 'Data Penggajian Karyawan',
    domain: 'SDM & Penggajian',
    description:
      'Rekap jam kerja, tarif upah per jam, dan gaji akhir untuk karyawan lintas divisi.',
    fileName: 'payroll_karyawan.csv',
    format: 'csv',
    highlights: '12 baris · 6 kolom · Kolom identifier & numerik',
  },
  {
    id: 'sales_multisheet',
    title: 'Penjualan & Inventaris (Multi-Sheet)',
    domain: 'Ritel & Persediaan',
    description:
      'Workbook Excel dengan 2 worksheet (Penjualan & Inventaris) termasuk 1 nilai kosong dan kolom kode ambigu.',
    fileName: 'penjualan_inventaris.xlsx',
    format: 'xlsx',
    highlights: '2 worksheet · Uji pilih sheet & kualitas data',
  },
];

const CASHFLOW_CSV = `tanggal,deskripsi,tipe,kategori,nominal,saldo
2026-01-03,Pembayaran termin 1 proyek taman kota,Pemasukan,Pendapatan Proyek,45000000,45000000
2026-01-05,Pembelian bibit tanaman dan pupuk awal,Pengeluaran,Material,12500000,32500000
2026-01-08,Sewa kendaraan angkut material,Pengeluaran,Transportasi,3200000,29300000
2026-01-12,Gaji tim lapangan minggu kedua,Pengeluaran,Tenaga Kerja,8500000,20800000
2026-01-18,Pelunasan jasa desain lanskap klien B,Pemasukan,Jasa Desain,18000000,38800000
2026-01-22,Pembelian peralatan irigasi tetes,Pengeluaran,Material,6400000,32400000
2026-01-27,Tagihan listrik kantor dan gudang,Pengeluaran,Operasional,1850000,30550000
2026-02-02,Termin 2 proyek taman kota,Pemasukan,Pendapatan Proyek,35000000,65550000
2026-02-06,Gaji tim lapangan awal Februari,Pengeluaran,Tenaga Kerja,9000000,56550000
2026-02-10,Pengiriman tanah subur dan media tanam,Pengeluaran,Material,11200000,45350000
2026-02-14,Sewa truk pengangkut pohon pelindung,Pengeluaran,Transportasi,4500000,40850000
2026-02-19,Pendapatan perawatan rutin bulanan,Pemasukan,Pemeliharaan,12000000,52850000
2026-02-24,Biaya perizinan dan administrasi proyek,Pengeluaran,Operasional,2400000,50450000
2026-03-03,Pembayaran uang muka proyek cluster baru,Pemasukan,Pendapatan Proyek,50000000,100450000
2026-03-07,Pembelian rumput gajah mini dan tanaman hias,Pengeluaran,Material,16800000,83650000
2026-03-12,Gaji tim lapangan bulan Maret,Pengeluaran,Tenaga Kerja,9500000,74150000
2026-03-18,Biaya BBM dan perawatan mesin potong,Pengeluaran,Operasional,2150000,72000000
2026-03-25,Pendapatan tambahan penataan taman kafe,Pemasukan,Jasa Desain,14500000,86500000`;

const PAYROLL_CSV = `id,nama,divisi,jam_kerja,nominal_upah,gaji_akhir
001,Andi Pratama,Operasional,160,25000,4000000
002,Budi Santoso,Logistik,176,25000,4400000
003,Citra Lestari,Administrasi,152,28000,4256000
004,Dewi Anggraini,Operasional,168,25000,4200000
005,Eko Wijaya,Teknis,184,30000,5520000
006,Fajar Nugroho,Logistik,160,25000,4000000
007,Gita Permata,Administrasi,160,28000,4480000
008,Hendra Gunawan,Teknis,172,30000,5160000
009,Indah Kusuma,Operasional,148,25000,3700000
010,Joko Susilo,Logistik,164,25000,4100000
011,Kartika Sari,Teknis,180,30000,5400000
012,Lukman Hakim,Operasional,160,25000,4000000`;

function buildSalesMultisheetXlsx(): Buffer {
  const wb = XLSX.utils.book_new();
  const salesRows = [
    { tanggal: '2026-04-01', produk: 'Kopi Arabika 250g', kategori: 'Minuman', kuantitas: 24, harga_satuan: 85000, total_penjualan: 2040000, kode_x: 'A1' },
    { tanggal: '2026-04-02', produk: 'Teh Hijau Matcha', kategori: 'Minuman', kuantitas: 18, harga_satuan: 65000, total_penjualan: 1170000, kode_x: 'A2' },
    { tanggal: '2026-04-03', produk: 'Roti Sourdough', kategori: 'Roti & Kue', kuantitas: 30, harga_satuan: 45000, total_penjualan: 1350000, kode_x: 'B1' },
    { tanggal: '2026-04-05', produk: 'Kopi Robusta 500g', kategori: 'Minuman', kuantitas: 15, harga_satuan: 110000, total_penjualan: 1650000, kode_x: 'A1' },
    { tanggal: '2026-04-07', produk: 'Croissant Mentega', kategori: 'Roti & Kue', kuantitas: 42, harga_satuan: 32000, total_penjualan: 1344000, kode_x: 'B2' },
    { tanggal: '2026-04-10', produk: 'Granola Madu', kategori: 'Makanan Ringan', kuantitas: 20, harga_satuan: 72000, total_penjualan: 1440000, kode_x: 'C1' },
    { tanggal: '2026-04-12', produk: 'Kopi Arabika 250g', kategori: 'Minuman', kuantitas: null, harga_satuan: 85000, total_penjualan: 1700000, kode_x: 'A1' },
    { tanggal: '2026-04-14', produk: 'Kacang Panggang', kategori: 'Makanan Ringan', kuantitas: 25, harga_satuan: 48000, total_penjualan: 1200000, kode_x: 'C2' },
    { tanggal: '2026-04-18', produk: 'Roti Sourdough', kategori: 'Roti & Kue', kuantitas: 28, harga_satuan: 45000, total_penjualan: 1260000, kode_x: 'B1' },
    { tanggal: '2026-04-21', produk: 'Teh Hijau Matcha', kategori: 'Minuman', kuantitas: 22, harga_satuan: 65000, total_penjualan: 1430000, kode_x: 'A2' },
    { tanggal: '2026-04-25', produk: 'Kopi Arabika 250g', kategori: 'Minuman', kuantitas: 35, harga_satuan: 85000, total_penjualan: 2975000, kode_x: 'A1' },
    { tanggal: '2026-04-28', produk: 'Croissant Mentega', kategori: 'Roti & Kue', kuantitas: 50, harga_satuan: 32000, total_penjualan: 1600000, kode_x: 'B2' },
  ];

  const inventoryRows = [
    { sku: 'INV-01', nama_item: 'Biji Kopi Arabika', kategori: 'Bahan Baku', stok_tersedia: 42, stok_minimum: 20, nilai_persediaan: 8400000 },
    { sku: 'INV-02', nama_item: 'Biji Kopi Robusta', kategori: 'Bahan Baku', stok_tersedia: 15, stok_minimum: 20, nilai_persediaan: 2400000 },
    { sku: 'INV-03', nama_item: 'Bubuk Matcha Premium', kategori: 'Bahan Baku', stok_tersedia: 12, stok_minimum: 15, nilai_persediaan: 3600000 },
    { sku: 'INV-04', nama_item: 'Tepung Terigu Protein Tinggi', kategori: 'Bahan Roti', stok_tersedia: 85, stok_minimum: 30, nilai_persediaan: 1700000 },
    { sku: 'INV-05', nama_item: 'Mentega Impor', kategori: 'Bahan Roti', stok_tersedia: 18, stok_minimum: 25, nilai_persediaan: 2880000 },
    { sku: 'INV-06', nama_item: 'Kemasan Pouch 250g', kategori: 'Kemasan', stok_tersedia: 320, stok_minimum: 100, nilai_persediaan: 960000 },
  ];

  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(salesRows), 'Penjualan');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(inventoryRows), 'Inventaris');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

export function getDemoBuffer(demoId: string): { buffer: Buffer; meta: DemoDatasetMeta } | null {
  const meta = DEMO_DATASETS.find((d) => d.id === demoId);
  if (!meta) return null;

  if (demoId === 'expenses') {
    const filePath = path.resolve('public/assets/aistudio/expenses_d29b086c.csv');
    if (fs.existsSync(filePath)) {
      return { buffer: fs.readFileSync(filePath), meta };
    }
  }
  if (demoId === 'projects') {
    const filePath = path.resolve('public/assets/aistudio/projects_80d0330a.csv');
    if (fs.existsSync(filePath)) {
      return { buffer: fs.readFileSync(filePath), meta };
    }
  }
  if (demoId === 'cashflow') {
    return { buffer: Buffer.from(CASHFLOW_CSV, 'utf-8'), meta };
  }
  if (demoId === 'payroll') {
    return { buffer: Buffer.from(PAYROLL_CSV, 'utf-8'), meta };
  }
  if (demoId === 'sales_multisheet') {
    return { buffer: buildSalesMultisheetXlsx(), meta };
  }
  return null;
}
