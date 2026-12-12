import { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Toaster } from '@/components/ui/sonner';
import { TopNav, type AppStage } from './components/TopNav.tsx';
import { UploadStage } from './components/UploadStage.tsx';
import { PreviewStage } from './components/PreviewStage.tsx';
import { ResultStage } from './components/ResultStage.tsx';
import { AskDatasetPanel } from './components/AskDatasetPanel.tsx';
import type {
  AskDatasetResponsePayload,
  ClarificationInput,
  DemoDatasetMeta,
  InterpretResponsePayload,
  ParsedDatasetPayload,
} from './shared/types.ts';

const DEFAULT_CLARIFICATIONS: ClarificationInput = {
  datasetContextNote: '',
  columnDescriptions: {},
  narrativeLength: 'standar',
  audience: 'umum',
  includeDiagram: true,
};

export default function App() {
  const [stage, setStage] = useState<AppStage>('upload');
  const [demos, setDemos] = useState<DemoDatasetMeta[]>([]);
  const [dataset, setDataset] = useState<ParsedDatasetPayload | null>(null);
  const [clarifications, setClarifications] = useState<ClarificationInput>(
    DEFAULT_CLARIFICATIONS
  );
  const [result, setResult] = useState<InterpretResponsePayload | null>(null);

  const [isParsing, setIsParsing] = useState(false);
  const [parsingTarget, setParsingTarget] = useState<string | null>(null);
  const [isSwitchingSheet, setIsSwitchingSheet] = useState(false);
  const [isInterpreting, setIsInterpreting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [stage]);

  useEffect(() => {
    fetch('/api/demos')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.demos)) {
          setDemos(data.demos);
        }
      })
      .catch(() => {
        // Non-blocking: demos will remain empty if offline
      });
  }, []);

  const handleUploadFile = async (file: File) => {
    setErrorMessage(null);
    setIsParsing(true);
    setParsingTarget('upload');

    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch('/api/datasets/parse', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Gagal membaca file yang diunggah.');
      }

      setDataset(data as ParsedDatasetPayload);
      setResult(null);
      setClarifications(DEFAULT_CLARIFICATIONS);
      setStage('preview');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Terjadi kesalahan saat memproses file.'
      );
    } finally {
      setIsParsing(false);
      setParsingTarget(null);
    }
  };

  const handleSelectDemo = async (demoId: string) => {
    setErrorMessage(null);
    setIsParsing(true);
    setParsingTarget(demoId);

    try {
      const res = await fetch(`/api/demos/${encodeURIComponent(demoId)}/parse`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Gagal memuat dataset contoh.');
      }

      setDataset(data as ParsedDatasetPayload);
      setResult(null);
      setClarifications(DEFAULT_CLARIFICATIONS);
      setStage('preview');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal memuat dataset contoh.'
      );
    } finally {
      setIsParsing(false);
      setParsingTarget(null);
    }
  };

  const handleSwitchSheet = async (sheetName: string) => {
    if (!dataset) return;
    setErrorMessage(null);
    setIsSwitchingSheet(true);

    try {
      const res = await fetch('/api/datasets/switch-sheet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          datasetId: dataset.datasetId,
          sheetName,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Gagal berpindah worksheet.');
      }
      setDataset(data as ParsedDatasetPayload);
      setResult(null);
      setClarifications(DEFAULT_CLARIFICATIONS);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal membaca worksheet yang dipilih.'
      );
    } finally {
      setIsSwitchingSheet(false);
    }
  };

  const handleInterpret = async (overrideClarifications?: ClarificationInput) => {
    if (!dataset) return;
    const activeClarifications = overrideClarifications ?? clarifications;
    setErrorMessage(null);
    setIsInterpreting(true);
    setStage('result');

    try {
      const res = await fetch('/api/datasets/interpret', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          datasetId: dataset.datasetId,
          clarifications: activeClarifications,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Gagal menyusun interpretasi AI.');
      }
      setResult(data as InterpretResponsePayload);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal menghubungi layanan interpretasi AI.'
      );
      setStage('preview');
    } finally {
      setIsInterpreting(false);
    }
  };

  const handleAskQuestion = async (
    question: string
  ): Promise<AskDatasetResponsePayload> => {
    if (!dataset) {
      throw new Error('Belum ada dataset aktif.');
    }
    const res = await fetch('/api/datasets/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        datasetId: dataset.datasetId,
        question,
        clarifications,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.error || 'Gagal menjawab pertanyaan.');
    }
    return data as AskDatasetResponsePayload;
  };

  const handleReset = () => {
    setDataset(null);
    setResult(null);
    setClarifications(DEFAULT_CLARIFICATIONS);
    setErrorMessage(null);
    setStage('upload');
  };

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <TopNav
        activeStage={stage}
        hasDataset={Boolean(dataset)}
        hasResult={Boolean(result) || isInterpreting}
        onNavigate={(nextStage) => {
          setErrorMessage(null);
          setStage(nextStage);
        }}
        onReset={handleReset}
      />

      <main className="flex-1">
        {stage === 'upload' && (
          <UploadStage
            demos={demos}
            isParsing={isParsing}
            parsingTarget={parsingTarget}
            errorMessage={errorMessage}
            onUploadFile={handleUploadFile}
            onSelectDemo={handleSelectDemo}
          />
        )}

        {stage === 'preview' && dataset && (
          <PreviewStage
            dataset={dataset}
            clarifications={clarifications}
            isSwitchingSheet={isSwitchingSheet}
            isInterpreting={isInterpreting}
            errorMessage={errorMessage}
            onChangeClarifications={setClarifications}
            onSwitchSheet={handleSwitchSheet}
            onBackToUpload={() => {
              setErrorMessage(null);
              setStage('upload');
            }}
            onInterpret={() => void handleInterpret()}
          />
        )}

        {stage === 'result' && dataset && (
          <ResultStage
            dataset={dataset}
            result={result}
            clarifications={clarifications}
            isInterpreting={isInterpreting}
            onChangeClarifications={setClarifications}
            onRegenerate={(override) => void handleInterpret(override)}
            onBackToPreview={() => setStage('preview')}
            onAskQuestion={handleAskQuestion}
          />
        )}

        {stage === 'ask' && dataset && (
          <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-10 space-y-6">
            <div className="space-y-2 border-b border-border pb-4">
              <button
                type="button"
                onClick={() => setStage(result ? 'result' : 'preview')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <ArrowLeft className="size-3.5" />
                {result ? 'Kembali ke Hasil Narasi' : 'Kembali ke Pratinjau'}
              </button>
              <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-foreground">
                Tanya Dataset Aktif
              </h1>
              <p className="text-sm text-muted-foreground tabular-nums">
                {dataset.fileName} · {dataset.activeSheet} ·{' '}
                {dataset.rowCount.toLocaleString('id-ID')} baris · {dataset.columnCount} kolom
              </p>
            </div>

            <AskDatasetPanel dataset={dataset} onAskQuestion={handleAskQuestion} />
          </div>
        )}
      </main>

      <footer className="border-t border-border py-6 px-4 sm:px-6 text-center text-xs text-muted-foreground">
        AI Data Translator · Statistik dihitung deterministik · Narasi disusun berdasarkan metrik terverifikasi
      </footer>

      <Toaster theme="light" position="bottom-right" />
    </div>
  );
}
