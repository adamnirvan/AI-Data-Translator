import { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  FileJson,
  RefreshCw,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { buildMarkdownReport } from '../lib/exportReport.ts';
import type {
  AskDatasetResponsePayload,
  AudienceType,
  ClarificationInput,
  InterpretResponsePayload,
  NarrativeLength,
  ParsedDatasetPayload,
} from '../shared/types.ts';
import { AskDatasetPanel } from './AskDatasetPanel.tsx';
import { DiagramPanel } from './DiagramPanel.tsx';

interface ResultStageProps {
  dataset: ParsedDatasetPayload;
  result: InterpretResponsePayload | null;
  clarifications: ClarificationInput;
  isInterpreting: boolean;
  onChangeClarifications: (next: ClarificationInput) => void;
  onRegenerate: (overrideClarifications?: ClarificationInput) => void;
  onBackToPreview: () => void;
  onAskQuestion: (question: string) => Promise<AskDatasetResponsePayload>;
}

const CONFIDENCE_LABEL_ID = {
  high: 'Keyakinan Tinggi',
  medium: 'Keyakinan Sedang',
  low: 'Keyakinan Rendah',
} as const;

const FINDING_TYPE_ID = {
  descriptive: 'Deskriptif',
  analytical: 'Analitis',
  data_quality: 'Kualitas Data',
} as const;

const LENGTH_LABELS: Record<NarrativeLength, string> = {
  singkat: 'Singkat',
  standar: 'Standar',
  detail: 'Detail',
};

const AUDIENCE_LABELS: Record<AudienceType, string> = {
  umum: 'Audiens: Umum',
  manajerial: 'Audiens: Manajerial',
  teknis: 'Audiens: Teknis',
};

export function ResultStage({
  dataset,
  result,
  clarifications,
  isInterpreting,
  onChangeClarifications,
  onRegenerate,
  onBackToPreview,
  onAskQuestion,
}: ResultStageProps) {
  const [copied, setCopied] = useState(false);

  if (isInterpreting || !result) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 space-y-8">
        <div className="space-y-3 max-w-2xl">
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-4 w-64" />
        </div>
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-4">
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-56 w-full" />
          </div>
          <div className="space-y-4">
            <Skeleton className="h-48 w-full" />
            <Skeleton className="h-40 w-full" />
          </div>
        </div>
      </div>
    );
  }

  const { interpretation, selectedDiagram } = result;
  const diagramsToDisplay =
    result.availableDiagrams.length > 0
      ? result.availableDiagrams
      : dataset.availableDiagrams;
  const showDiagram = clarifications.includeDiagram && diagramsToDisplay.length > 0;

  const handleCopyMarkdown = async () => {
    try {
      const md = buildMarkdownReport(dataset, result);
      await navigator.clipboard.writeText(md);
      setCopied(true);
      toast.success('Narasi dan statistik berhasil disalin ke clipboard.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Tidak dapat menyalin otomatis. Gunakan tombol unduh ringkasan.');
    }
  };

  const handleDownloadMarkdown = () => {
    const md = buildMarkdownReport(dataset, result);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${dataset.fileName.replace(/\.[^.]+$/, '')}-ringkasan.md`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Ringkasan Markdown diunduh.');
  };

  const handleDownloadJson = () => {
    const payload = {
      dataset: {
        fileName: dataset.fileName,
        activeSheet: dataset.activeSheet,
        rowCount: dataset.rowCount,
        columnCount: dataset.columnCount,
      },
      interpretation,
      computedMetrics: dataset.computedMetrics,
      diagrams: showDiagram ? diagramsToDisplay : [],
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${dataset.fileName.replace(/\.[^.]+$/, '')}-interpretasi.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Berkas JSON interpretasi diunduh.');
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10 space-y-10">
      {/* Top Action & Adjustment Bar */}
      <div className="flex flex-col gap-4 border-b border-border pb-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <button
            type="button"
            onClick={onBackToPreview}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <ArrowLeft className="size-3.5" />
            Kembali ke Pratinjau &amp; Klarifikasi
          </button>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground tabular-nums">
            <span className="font-medium text-foreground">{dataset.fileName}</span>
            <span aria-hidden="true">·</span>
            <span>Worksheet: {dataset.activeSheet}</span>
            <span aria-hidden="true">·</span>
            <span>{dataset.rowCount.toLocaleString('id-ID')} baris</span>
            <span aria-hidden="true">·</span>
            <span>{dataset.columnCount} kolom</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Select
            value={clarifications.narrativeLength}
            onValueChange={(val) => {
              if (!val) return;
              const next = { ...clarifications, narrativeLength: val as NarrativeLength };
              onChangeClarifications(next);
            }}
          >
            <SelectTrigger aria-label="Panjang narasi" size="sm" className="bg-card">
              <SelectValue>{LENGTH_LABELS[clarifications.narrativeLength]}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="singkat">Singkat</SelectItem>
              <SelectItem value="standar">Standar</SelectItem>
              <SelectItem value="detail">Detail</SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={clarifications.audience}
            onValueChange={(val) => {
              if (!val) return;
              const next = { ...clarifications, audience: val as AudienceType };
              onChangeClarifications(next);
            }}
          >
            <SelectTrigger aria-label="Audiens narasi" size="sm" className="bg-card">
              <SelectValue>{AUDIENCE_LABELS[clarifications.audience]}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="umum">Audiens: Umum</SelectItem>
              <SelectItem value="manajerial">Audiens: Manajerial</SelectItem>
              <SelectItem value="teknis">Audiens: Teknis</SelectItem>
            </SelectContent>
          </Select>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onRegenerate()}
          >
            <RefreshCw className="size-3.5" />
            Perbarui Narasi
          </Button>
        </div>
      </div>

      {/* Main Two-Column Reading Layout */}
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* Primary Reading Column: Narrative is Visual Priority */}
        <article className="min-w-0 space-y-10">
          <header className="space-y-3 max-w-3xl">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-muted-foreground">
              <span className="text-primary">
                {interpretation.dataset_understanding.proposed_type}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {CONFIDENCE_LABEL_ID[interpretation.dataset_understanding.confidence]} (Inferensi)
              </span>
            </div>
            <h1
              className="font-editorial text-3xl sm:text-4xl font-semibold tracking-tight text-foreground leading-[1.16]"
              style={{ textWrap: 'balance' }}
            >
              {interpretation.narrative.title}
            </h1>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {interpretation.dataset_understanding.purpose}
            </p>
          </header>

          {/* Descriptive Layer */}
          <section aria-labelledby="descriptive-heading" className="max-w-3xl space-y-4">
            <h2
              id="descriptive-heading"
              className="font-editorial text-xl font-semibold text-foreground border-b border-border pb-2"
            >
              Gambaran Deskriptif Dataset
            </h2>
            <div className="space-y-4 text-base leading-[1.78] text-foreground/95">
              {interpretation.narrative.descriptive_paragraphs.map((para, idx) => (
                <p key={idx}>{para}</p>
              ))}
            </div>
          </section>

          {/* Analytical Layer */}
          {interpretation.narrative.analytical_paragraphs.length > 0 && (
            <section aria-labelledby="analytical-heading" className="max-w-3xl space-y-4">
              <h2
                id="analytical-heading"
                className="font-editorial text-xl font-semibold text-foreground border-b border-border pb-2"
              >
                Analisis Pola &amp; Perbandingan
              </h2>
              <div className="space-y-4 text-base leading-[1.78] text-foreground/95">
                {interpretation.narrative.analytical_paragraphs.map((para, idx) => (
                  <p key={idx}>{para}</p>
                ))}
              </div>
            </section>
          )}

          {/* Closing Summary */}
          <section aria-labelledby="closing-heading" className="max-w-3xl space-y-3">
            <h2
              id="closing-heading"
              className="font-editorial text-lg font-semibold text-foreground"
            >
              Simpulan Utama
            </h2>
            <div className="rounded-lg border border-border bg-secondary/50 p-5">
              <p className="text-base leading-relaxed text-foreground">
                {interpretation.narrative.closing_summary}
              </p>
            </div>
          </section>

          {/* Optional Diagram Section */}
          {diagramsToDisplay.length > 0 && (
            <section aria-labelledby="diagram-section-heading" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-3">
                <div>
                  <h2
                    id="diagram-section-heading"
                    className="font-editorial text-xl font-semibold text-foreground"
                  >
                    Diagram Pendukung (Opsional)
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Visualisasi ringkas dari hasil agregasi statistik aplikasi.
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  <Label
                    htmlFor="toggle-result-diagram"
                    className="text-xs text-muted-foreground cursor-pointer"
                  >
                    Tampilkan Diagram
                  </Label>
                  <Switch
                    id="toggle-result-diagram"
                    checked={clarifications.includeDiagram}
                    onCheckedChange={(checked) =>
                      onChangeClarifications({
                        ...clarifications,
                        includeDiagram: Boolean(checked),
                      })
                    }
                  />
                </div>
              </div>

              {showDiagram ? (
                <DiagramPanel
                  diagrams={diagramsToDisplay}
                  initialDiagramId={selectedDiagram?.id}
                  caption={interpretation.diagram_caption}
                />
              ) : (
                <p className="text-sm text-muted-foreground italic">
                  Diagram disembunyikan. Aktifkan sakelar di atas untuk melihat visualisasi.
                </p>
              )}
            </section>
          )}

          {/* Findings with Evidence Refs */}
          {interpretation.findings.length > 0 && (
            <section aria-labelledby="findings-heading" className="space-y-4">
              <h2
                id="findings-heading"
                className="font-editorial text-xl font-semibold text-foreground border-b border-border pb-2"
              >
                Temuan &amp; Referensi Bukti
              </h2>
              <div className="divide-y divide-border rounded-lg border border-border bg-card">
                {interpretation.findings.map((finding, idx) => (
                  <div key={idx} className="p-5 space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span className="font-semibold text-primary">
                        {FINDING_TYPE_ID[finding.type]}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-foreground">{finding.title}</span>
                    </div>
                    <p className="text-sm leading-relaxed text-foreground/90">
                      {finding.explanation}
                    </p>
                    {finding.evidence_refs.length > 0 && (
                      <p className="font-mono text-xs text-muted-foreground pt-1">
                        Bukti metrik: {finding.evidence_refs.join(' · ')}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Contextual Q&A */}
          <section id="qa-section" aria-label="Tanya jawab dataset">
            <AskDatasetPanel dataset={dataset} onAskQuestion={onAskQuestion} />
          </section>
        </article>

        {/* Right Supporting Rail: Stats, Assumptions, Limitations, Export */}
        <aside className="space-y-6">
          {/* Export Card */}
          <Card className="shadow-none">
            <CardHeader className="pb-3">
              <CardTitle className="font-editorial text-base font-medium">
                Salin &amp; Ekspor Hasil
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              <Button
                type="button"
                variant="default"
                size="sm"
                className="w-full justify-start"
                onClick={() => void handleCopyMarkdown()}
              >
                {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
                {copied ? 'Narasi Disalin' : 'Salin Narasi Lengkap'}
              </Button>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleDownloadMarkdown}
                >
                  <Download className="size-3.5" />
                  Unduh .md
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleDownloadJson}
                >
                  <FileJson className="size-3.5" />
                  Unduh .json
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Supporting Statistics */}
          <Card className="shadow-none">
            <CardHeader className="pb-3">
              <CardTitle className="font-editorial text-base font-medium">
                Statistik Pendukung
              </CardTitle>
              <CardDescription>
                Angka terhitung langsung dari parser dan profiler aplikasi.
              </CardDescription>
            </CardHeader>
            <CardContent className="divide-y divide-border p-0 px-6 pb-4">
              {interpretation.supporting_statistics.map((stat, idx) => (
                <div key={idx} className="py-3 space-y-1">
                  <div className="text-xs text-muted-foreground">{stat.label}</div>
                  <div className="text-sm font-semibold text-foreground tabular-nums">
                    {stat.value}
                  </div>
                  <div className="font-mono text-[11px] text-muted-foreground">
                    sumber: {stat.source}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Assumptions & Limitations */}
          <Card className="shadow-none">
            <CardHeader className="pb-2">
              <CardTitle className="font-editorial text-base font-medium">
                Asumsi &amp; Keterbatasan
              </CardTitle>
              <CardDescription>
                Membedakan fakta terhitung dari inferensi dan hal yang belum dapat disimpulkan.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-0">
              <Accordion multiple defaultValue={['assumptions', 'limitations']}>
                <AccordionItem value="assumptions">
                  <AccordionTrigger className="text-sm">
                    Asumsi Konteks ({interpretation.dataset_understanding.assumptions.length})
                  </AccordionTrigger>
                  <AccordionContent>
                    {interpretation.dataset_understanding.assumptions.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        Tidak ada asumsi tambahan yang diperlukan.
                      </p>
                    ) : (
                      <ul className="list-disc pl-4 space-y-1.5 text-xs leading-relaxed text-muted-foreground">
                        {interpretation.dataset_understanding.assumptions.map((a, i) => (
                          <li key={i}>{a}</li>
                        ))}
                      </ul>
                    )}
                  </AccordionContent>
                </AccordionItem>

                <AccordionItem value="limitations">
                  <AccordionTrigger className="text-sm">
                    Keterbatasan Analisis ({interpretation.limitations.length})
                  </AccordionTrigger>
                  <AccordionContent>
                    {interpretation.limitations.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        Tidak ada keterbatasan khusus yang tercatat.
                      </p>
                    ) : (
                      <ul className="list-disc pl-4 space-y-1.5 text-xs leading-relaxed text-muted-foreground">
                        {interpretation.limitations.map((l, i) => (
                          <li key={i}>{l}</li>
                        ))}
                      </ul>
                    )}
                  </AccordionContent>
                </AccordionItem>

                {interpretation.clarification_questions.length > 0 && (
                  <AccordionItem value="clarifications">
                    <AccordionTrigger className="text-sm">
                      Klarifikasi Lanjutan ({interpretation.clarification_questions.length})
                    </AccordionTrigger>
                    <AccordionContent>
                      <ul className="list-disc pl-4 space-y-1.5 text-xs leading-relaxed text-muted-foreground">
                        {interpretation.clarification_questions.map((q, i) => (
                          <li key={i}>{q}</li>
                        ))}
                      </ul>
                    </AccordionContent>
                  </AccordionItem>
                )}
              </Accordion>
            </CardContent>
          </Card>

          <Separator />

          <p className="text-xs text-muted-foreground leading-relaxed">
            Catatan metodologi: Statistik dihitung deterministik di server. Narasi dihasilkan dari
            metrik terhitung dan sampel terbatas; sel dataset diperlakukan sebagai data pasif.
          </p>
        </aside>
      </div>
    </div>
  );
}
