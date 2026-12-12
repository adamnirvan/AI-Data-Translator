import { AlertCircle, AlertTriangle, ArrowLeft, ArrowRight, Info, Loader2 } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import type {
  AudienceType,
  ClarificationInput,
  ColumnInferredType,
  ColumnProfile,
  NarrativeLength,
  ParsedDatasetPayload,
} from '../shared/types.ts';

interface PreviewStageProps {
  dataset: ParsedDatasetPayload;
  clarifications: ClarificationInput;
  isSwitchingSheet: boolean;
  isInterpreting: boolean;
  errorMessage: string | null;
  onChangeClarifications: (next: ClarificationInput) => void;
  onSwitchSheet: (sheetName: string) => void;
  onBackToUpload: () => void;
  onInterpret: () => void;
}

const TYPE_LABEL_ID: Record<ColumnInferredType, string> = {
  identifier: 'Pengenal (ID)',
  numeric: 'Numerik',
  date: 'Tanggal / Waktu',
  boolean: 'Boolean',
  categorical: 'Kategorikal',
  string: 'Teks',
  unknown: 'Tidak Diketahui',
};

const LENGTH_LABELS: Record<NarrativeLength, string> = {
  singkat: 'Singkat',
  standar: 'Standar',
  detail: 'Detail',
};

const AUDIENCE_LABELS: Record<AudienceType, string> = {
  umum: 'Umum',
  manajerial: 'Manajerial',
  teknis: 'Teknis',
};

function formatNumber(n: number): string {
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(n);
}

function tryFormatNumericCell(val: string | number | boolean | null): string | null {
  if (val === null || typeof val === 'boolean') return null;
  if (typeof val === 'number') return formatNumber(val);
  const cleaned = val.trim().replace(/^(rp\.?|idr|usd|\$)\s*/i, '');
  if (/^-?\d+(\.\d+)?$/.test(cleaned)) {
    const n = Number(cleaned);
    return Number.isFinite(n) ? formatNumber(n) : null;
  }
  return null;
}

function summarizeColumnStats(col: ColumnProfile): string {
  if (col.inferredType === 'numeric' && col.numericStats) {
    return `Rentang ${formatNumber(col.numericStats.min)} – ${formatNumber(
      col.numericStats.max
    )} · Rata-rata ${formatNumber(col.numericStats.mean)} · Median ${formatNumber(
      col.numericStats.median
    )}`;
  }
  if (col.inferredType === 'date' && col.dateRange) {
    return `${col.dateRange.min} s.d. ${col.dateRange.max} (${col.dateRange.distinctPeriods} periode)`;
  }
  if ((col.inferredType === 'categorical' || col.inferredType === 'boolean') && col.topCategories?.length) {
    return col.topCategories
      .slice(0, 3)
      .map((c) => `${c.value} (${c.count})`)
      .join(', ');
  }
  if (col.inferredType === 'identifier') {
    return `Pengenal unik (contoh: ${col.sampleValues.slice(0, 2).join(', ') || '—'})`;
  }
  return col.sampleValues.slice(0, 2).join(', ') || 'Tidak ada nilai';
}

export function PreviewStage({
  dataset,
  clarifications,
  isSwitchingSheet,
  isInterpreting,
  errorMessage,
  onChangeClarifications,
  onSwitchSheet,
  onBackToUpload,
  onInterpret,
}: PreviewStageProps) {
  const ambiguousCols = dataset.columns.filter((c) => c.isAmbiguous);
  const fileSizeKb = Math.max(1, Math.round(dataset.fileSize / 1024));

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10 space-y-8">
      {/* Header Metadata Strip */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-border pb-6">
        <div className="space-y-2">
          <button
            type="button"
            onClick={onBackToUpload}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <ArrowLeft className="size-3.5" />
            Ganti Dataset
          </button>
          <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-foreground">
            Pratinjau &amp; Profil Dataset
          </h1>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-muted-foreground tabular-nums">
            <span className="font-medium text-foreground">{dataset.fileName}</span>
            <span aria-hidden="true">·</span>
            <span>{dataset.rowCount.toLocaleString('id-ID')} baris</span>
            <span aria-hidden="true">·</span>
            <span>{dataset.columnCount} kolom</span>
            <span aria-hidden="true">·</span>
            <span>{fileSizeKb.toLocaleString('id-ID')} KB</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono uppercase text-xs">{dataset.format}</span>
          </div>
        </div>

        {/* Multi-sheet selector */}
        {dataset.sheetNames.length > 1 && (
          <div className="flex items-center gap-2.5">
            <Label htmlFor="sheet-selector" className="text-xs text-muted-foreground whitespace-nowrap">
              Worksheet:
            </Label>
            <Select
              value={dataset.activeSheet}
              onValueChange={(val) => {
                if (val && val !== dataset.activeSheet) {
                  onSwitchSheet(val);
                }
              }}
              disabled={isSwitchingSheet || isInterpreting}
            >
              <SelectTrigger id="sheet-selector" className="min-w-[170px] bg-card">
                <SelectValue placeholder="Pilih worksheet" />
              </SelectTrigger>
              <SelectContent>
                {dataset.sheetNames.map((sheet) => (
                  <SelectItem key={sheet} value={sheet}>
                    {sheet}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      {errorMessage && (
        <Alert variant="destructive" role="alert">
          <AlertCircle className="size-4" />
          <AlertTitle>Terjemahan Tidak Dapat Diproses</AlertTitle>
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* Left Column: Data Sample, Schema, Quality */}
        <div className="min-w-0 space-y-6">
          <Tabs defaultValue="sample" className="space-y-4">
            <TabsList>
              <TabsTrigger value="sample">
                Sampel Data ({Math.min(12, dataset.sampleRows.length)} baris)
              </TabsTrigger>
              <TabsTrigger value="schema">
                Skema Kolom ({dataset.columnCount})
              </TabsTrigger>
              <TabsTrigger value="quality">
                Kualitas Data ({dataset.qualityIssues.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="sample" className="mt-0">
              <Card className="shadow-none">
                <CardHeader className="pb-3">
                  <CardTitle className="font-editorial text-lg font-medium">
                    Cuplikan Baris Awal
                  </CardTitle>
                  <CardDescription>
                    Menampilkan maksimal 12 baris pertama untuk memverifikasi struktur dan isi kolom.
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="overflow-x-auto border-t border-border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-12 text-xs text-muted-foreground">#</TableHead>
                          {dataset.columns.map((col) => (
                            <TableHead key={col.name} className="whitespace-nowrap">
                              <div className="flex flex-col py-1">
                                <span className="font-medium text-foreground">{col.name}</span>
                                <span className="text-[11px] font-normal text-muted-foreground">
                                  {TYPE_LABEL_ID[col.inferredType]}
                                </span>
                              </div>
                            </TableHead>
                          ))}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {dataset.sampleRows.map((row, idx) => (
                          <TableRow key={idx}>
                            <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                              {idx + 1}
                            </TableCell>
                            {dataset.columns.map((col) => {
                              const rawVal = row[col.name];
                              const formattedNum =
                                col.inferredType === 'numeric'
                                  ? tryFormatNumericCell(rawVal)
                                  : null;
                              const isNum = formattedNum !== null;
                              return (
                                <TableCell
                                  key={col.name}
                                  className={`max-w-[240px] truncate text-sm ${
                                    isNum ? 'font-mono tabular-nums text-right' : ''
                                  }`}
                                  title={rawVal === null ? 'Kosong' : String(rawVal)}
                                >
                                  {rawVal === null || rawVal === '' ? (
                                    <span className="text-muted-foreground/60 italic">kosong</span>
                                  ) : isNum ? (
                                    formattedNum
                                  ) : (
                                    String(rawVal)
                                  )}
                                </TableCell>
                              );
                            })}
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="schema" className="mt-0">
              <Card className="shadow-none">
                <CardHeader className="pb-3">
                  <CardTitle className="font-editorial text-lg font-medium">
                    Inferensi Tipe &amp; Statistik Kolom
                  </CardTitle>
                  <CardDescription>
                    Dihitung secara deterministik. Kolom pengenal (ID) dan kategori tidak pernah
                    dihitung nilai rata-ratanya.
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="overflow-x-auto border-t border-border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Nama Kolom</TableHead>
                          <TableHead>Tipe</TableHead>
                          <TableHead className="text-right">Kosong</TableHead>
                          <TableHead className="text-right">Unik</TableHead>
                          <TableHead>Ringkasan Terhitung</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {dataset.columns.map((col) => (
                          <TableRow key={col.name}>
                            <TableCell className="font-medium align-top">
                              <div>{col.name}</div>
                              {col.isAmbiguous && (
                                <div className="text-xs font-normal text-amber-700 dark:text-amber-400 mt-0.5">
                                  Perlu klarifikasi arti/satuan
                                </div>
                              )}
                            </TableCell>
                            <TableCell className="align-top whitespace-nowrap text-sm">
                              {TYPE_LABEL_ID[col.inferredType]}
                            </TableCell>
                            <TableCell className="align-top text-right font-mono text-sm tabular-nums">
                              {col.missingCount}
                            </TableCell>
                            <TableCell className="align-top text-right font-mono text-sm tabular-nums">
                              {col.distinctCount}
                            </TableCell>
                            <TableCell className="align-top text-sm text-muted-foreground min-w-[240px]">
                              {summarizeColumnStats(col)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="quality" className="mt-0 space-y-3">
              {dataset.qualityIssues.length === 0 ? (
                <Card className="shadow-none">
                  <CardContent className="py-8 text-center text-sm text-muted-foreground">
                    Tidak ditemukan nilai kosong, baris duplikat, atau inkonsistensi format pada
                    dataset ini.
                  </CardContent>
                </Card>
              ) : (
                dataset.qualityIssues.map((issue) => {
                  const Icon =
                    issue.severity === 'critical'
                      ? AlertCircle
                      : issue.severity === 'warning'
                      ? AlertTriangle
                      : Info;
                  const severityText =
                    issue.severity === 'critical'
                      ? 'Kritis'
                      : issue.severity === 'warning'
                      ? 'Perhatian'
                      : 'Informasi';
                  return (
                    <Alert
                      key={issue.id}
                      variant={issue.severity === 'critical' ? 'destructive' : 'default'}
                      className="bg-card"
                    >
                      <Icon className="size-4" />
                      <AlertTitle className="flex items-center gap-2">
                        <span>{severityText}</span>
                        <span aria-hidden="true">·</span>
                        <span>{issue.title}</span>
                      </AlertTitle>
                      <AlertDescription>{issue.description}</AlertDescription>
                    </Alert>
                  );
                })
              )}
            </TabsContent>
          </Tabs>
        </div>

        {/* Right Column: Clarifications, Preferences, Trigger Interpretation */}
        <aside className="space-y-6">
          <Card className="shadow-none">
            <CardHeader className="pb-4">
              <CardTitle className="font-editorial text-lg font-medium">
                Klarifikasi &amp; Pengaturan Narasi
              </CardTitle>
              <CardDescription>
                Bantu AI memahami konteks agar asumsi lebih akurat sebelum menerjemahkan data.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="context-note">Konteks Dataset (Opsional)</Label>
                <Textarea
                  id="context-note"
                  rows={2}
                  placeholder="Contoh: Catatan pengeluaran proyek taman dalam mata uang Rupiah (IDR)."
                  value={clarifications.datasetContextNote ?? ''}
                  onChange={(e) =>
                    onChangeClarifications({
                      ...clarifications,
                      datasetContextNote: e.target.value,
                    })
                  }
                />
              </div>

              {ambiguousCols.length > 0 && (
                <div className="space-y-3 pt-1">
                  <Separator />
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-foreground">
                      Kolom Ambigu Terdeteksi ({ambiguousCols.length})
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Isi jika ingin memperjelas arti atau satuan; jika dikosongkan, AI akan
                      menuliskannya sebagai asumsi eksplisit.
                    </p>
                  </div>

                  <div className="space-y-3">
                    {ambiguousCols.slice(0, 5).map((col) => (
                      <div key={col.name} className="space-y-1.5">
                        <Label htmlFor={`clarify-${col.name}`} className="text-xs font-mono">
                          {col.name}
                        </Label>
                        <Input
                          id={`clarify-${col.name}`}
                          placeholder={col.ambiguityReason || 'Jelaskan arti atau satuan kolom ini'}
                          value={clarifications.columnDescriptions[col.name] ?? ''}
                          onChange={(e) =>
                            onChangeClarifications({
                              ...clarifications,
                              columnDescriptions: {
                                ...clarifications.columnDescriptions,
                                [col.name]: e.target.value,
                              },
                            })
                          }
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <Separator />

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="narrative-length" className="text-xs">
                    Panjang Narasi
                  </Label>
                  <Select
                    value={clarifications.narrativeLength}
                    onValueChange={(val) =>
                      val &&
                      onChangeClarifications({
                        ...clarifications,
                        narrativeLength: val as NarrativeLength,
                      })
                    }
                  >
                    <SelectTrigger id="narrative-length" className="w-full">
                      <SelectValue>{LENGTH_LABELS[clarifications.narrativeLength]}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="singkat">Singkat</SelectItem>
                      <SelectItem value="standar">Standar</SelectItem>
                      <SelectItem value="detail">Detail</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="audience-type" className="text-xs">
                    Audiens
                  </Label>
                  <Select
                    value={clarifications.audience}
                    onValueChange={(val) =>
                      val &&
                      onChangeClarifications({
                        ...clarifications,
                        audience: val as AudienceType,
                      })
                    }
                  >
                    <SelectTrigger id="audience-type" className="w-full">
                      <SelectValue>{AUDIENCE_LABELS[clarifications.audience]}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="umum">Umum</SelectItem>
                      <SelectItem value="manajerial">Manajerial</SelectItem>
                      <SelectItem value="teknis">Teknis</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
                <div className="space-y-0.5">
                  <Label htmlFor="include-diagram" className="text-sm font-medium cursor-pointer">
                    Generate Diagram Pendukung
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Opsional · Grafik dihitung langsung dari agregasi data
                  </p>
                </div>
                <Switch
                  id="include-diagram"
                  checked={clarifications.includeDiagram}
                  onCheckedChange={(checked) =>
                    onChangeClarifications({
                      ...clarifications,
                      includeDiagram: Boolean(checked),
                    })
                  }
                />
              </div>

              <Button
                type="button"
                size="lg"
                className="w-full justify-between"
                disabled={isInterpreting || isSwitchingSheet}
                onClick={onInterpret}
              >
                <span>
                  {isInterpreting ? 'Menyusun Narasi…' : 'Terjemahkan Dataset'}
                </span>
                {isInterpreting ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <ArrowRight className="size-4" />
                )}
              </Button>
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}
