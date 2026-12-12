import { useRef, useState, type DragEvent } from 'react';
import { FileSpreadsheet, Upload, AlertCircle, ArrowRight, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Separator } from '@/components/ui/separator';
import type { DemoDatasetMeta } from '../shared/types.ts';

interface UploadStageProps {
  demos: DemoDatasetMeta[];
  isParsing: boolean;
  parsingTarget: string | null;
  errorMessage: string | null;
  onUploadFile: (file: File) => void;
  onSelectDemo: (demoId: string) => void;
}

export function UploadStage({
  demos,
  isParsing,
  parsingTarget,
  errorMessage,
  onUploadFile,
  onSelectDemo,
}: UploadStageProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFileChange = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    onUploadFile(files[0]);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (isParsing) return;
    handleFileChange(e.dataTransfer.files);
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-7 sm:px-6 sm:py-9 space-y-8">
      {/* Editorial Hero */}
      <section className="space-y-3 max-w-3xl">
        <p className="text-xs font-medium tracking-wide text-muted-foreground">
          Penerjemah Dataset Terstruktur · CSV &amp; Excel (XLSX)
        </p>
        <h1
          className="font-editorial text-3xl sm:text-5xl font-semibold tracking-tight text-foreground leading-[1.12]"
          style={{ textWrap: 'balance' }}
        >
          Ubah tabel data mentah menjadi narasi Bahasa Indonesia yang jernih.
        </h1>
        <p className="text-base sm:text-lg text-muted-foreground leading-relaxed max-w-2xl">
          Unggah data arus kas, pengeluaran proyek, penggajian, penjualan, atau inventaris.
          Aplikasi menghitung statistik secara deterministik lalu menyusun narasi deskriptif,
          temuan analitis berbasis bukti, dan diagram pendukung opsional.
        </p>
      </section>

      {errorMessage && (
        <Alert variant="destructive" role="alert">
          <AlertCircle className="size-4" />
          <AlertTitle>Gagal Memuat Dataset</AlertTitle>
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      )}

      {/* Upload Dropzone */}
      <section aria-label="Unggah berkas dataset">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`rounded-xl border border-dashed transition-colors p-8 sm:p-10 text-center bg-card ${
            isDragging
              ? 'border-primary bg-primary/5'
              : 'border-border hover:border-primary/50'
          }`}
        >
          <input
            ref={inputRef}
            id="dataset-file-input"
            type="file"
            accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
            className="sr-only"
            aria-label="Pilih file CSV atau XLSX"
            onChange={(e) => {
              handleFileChange(e.target.files);
              e.target.value = '';
            }}
          />

          <div className="mx-auto flex max-w-md flex-col items-center gap-4">
            <div className="flex size-12 items-center justify-center rounded-lg border border-border bg-secondary text-primary">
              {isParsing && parsingTarget === 'upload' ? (
                <Loader2 className="size-5 animate-spin" />
              ) : (
                <Upload className="size-5" />
              )}
            </div>

            <div className="space-y-1.5">
              <h2 className="font-editorial text-xl font-medium text-foreground">
                Unggah Dataset CSV atau XLSX
              </h2>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Seret file ke area ini atau pilih dari perangkat Anda. Mendukung file multi-sheet
                Excel, maksimal 10 MB dan 50.000 baris.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <Button
                type="button"
                size="lg"
                disabled={isParsing}
                onClick={() => inputRef.current?.click()}
              >
                {isParsing && parsingTarget === 'upload' ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Memproses Berkas…
                  </>
                ) : (
                  <>
                    <FileSpreadsheet className="size-4" />
                    Pilih File CSV / XLSX
                  </>
                )}
              </Button>
            </div>

            <p className="text-xs text-muted-foreground">
              Format didukung: .csv, .xlsx, .xls · Diproses sementara tanpa disimpan permanen
            </p>
          </div>
        </div>
      </section>

      <Separator />

      {/* Multi-domain Demo Datasets */}
      <section className="space-y-6" aria-labelledby="demo-heading">
        <div className="space-y-1.5">
          <h2 id="demo-heading" className="font-editorial text-2xl font-semibold text-foreground">
            Atau Coba Dataset Contoh Lintas Domain
          </h2>
          <p className="text-sm text-muted-foreground">
            Pilih salah satu dataset siap pakai untuk melihat pratinjau skema, pemeriksaan kualitas
            data, dan hasil terjemahan naratif.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {demos.map((demo) => {
            const loadingThis = isParsing && parsingTarget === demo.id;
            return (
              <Card key={demo.id} className="flex flex-col justify-between shadow-none">
                <CardHeader className="space-y-2 pb-3">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>{demo.domain}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono uppercase">{demo.format}</span>
                  </div>
                  <CardTitle className="font-editorial text-lg leading-snug">
                    {demo.title}
                  </CardTitle>
                  <CardDescription className="text-sm leading-relaxed">
                    {demo.description}
                  </CardDescription>
                </CardHeader>

                <CardContent className="pt-0 space-y-4">
                  <p className="text-xs font-mono text-muted-foreground tabular-nums">
                    {demo.highlights}
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full justify-between"
                    disabled={isParsing}
                    onClick={() => onSelectDemo(demo.id)}
                    aria-label={`Muat dataset demo ${demo.title}`}
                  >
                    <span>{loadingThis ? 'Memuat Pratinjau…' : 'Muat & Pratinjau'}</span>
                    {loadingThis ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <ArrowRight className="size-3.5" />
                    )}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>
    </div>
  );
}
