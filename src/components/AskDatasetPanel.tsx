import { useState, type FormEvent } from 'react';
import { Loader2, Send, AlertCircle } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { AskDatasetResponsePayload, ParsedDatasetPayload } from '../shared/types.ts';

interface QAItem {
  question: string;
  response: AskDatasetResponsePayload;
}

interface AskDatasetPanelProps {
  dataset: ParsedDatasetPayload;
  onAskQuestion: (question: string) => Promise<AskDatasetResponsePayload>;
}

export function AskDatasetPanel({ dataset, onAskQuestion }: AskDatasetPanelProps) {
  const [question, setQuestion] = useState('');
  const [isAsking, setIsAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<QAItem[]>([]);

  const numericCol = dataset.columns.find((c) => c.inferredType === 'numeric');
  const catCol = dataset.columns.find((c) => c.inferredType === 'categorical');

  const suggestions: string[] = [
    'Apa ringkasan utama dan hal paling menonjol dari dataset ini?',
    catCol && numericCol
      ? `Kelompok ${catCol.name} mana yang memiliki total ${numericCol.name} paling besar?`
      : 'Bagaimana sebaran nilai pada kolom-kolom utama?',
    'Apa keterbatasan atau masalah kualitas data yang perlu diperhatikan?',
  ];

  const submitQuestion = async (qText: string) => {
    const trimmed = qText.trim();
    if (!trimmed || isAsking) return;
    setError(null);
    setIsAsking(true);
    try {
      const response = await onAskQuestion(trimmed);
      setHistory((prev) => [...prev, { question: trimmed, response }]);
      setQuestion('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses pertanyaan.');
    } finally {
      setIsAsking(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitQuestion(question);
  };

  return (
    <Card className="shadow-none">
      <CardHeader className="pb-4">
        <CardTitle className="font-editorial text-xl font-medium">
          Tanya Jawab Kontekstual Dataset
        </CardTitle>
        <CardDescription>
          Ajukan pertanyaan lanjutan tentang {dataset.fileName}. Jawaban hanya menggunakan metrik
          dan struktur dataset aktif.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-5">
        <div className="flex flex-wrap gap-2">
          {suggestions.map((s) => (
            <Button
              key={s}
              type="button"
              variant="outline"
              size="xs"
              disabled={isAsking}
              onClick={() => void submitQuestion(s)}
              className="text-left h-auto py-1.5 whitespace-normal"
            >
              {s}
            </Button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-2 sm:flex-row">
          <div className="flex-1">
            <Label htmlFor="qa-question-input" className="sr-only">
              Pertanyaan tentang dataset
            </Label>
            <Input
              id="qa-question-input"
              placeholder="Tulis pertanyaan Anda tentang data ini…"
              value={question}
              disabled={isAsking}
              onChange={(e) => setQuestion(e.target.value)}
            />
          </div>
          <Button type="submit" disabled={isAsking || question.trim().length < 2}>
            {isAsking ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Menjawab…
              </>
            ) : (
              <>
                <Send className="size-4" />
                Tanya
              </>
            )}
          </Button>
        </form>

        {error && (
          <Alert variant="destructive">
            <AlertCircle className="size-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {history.length > 0 && (
          <div className="space-y-4 border-t border-border pt-4">
            {history.map((item, idx) => (
              <div key={idx} className="space-y-2 border-b border-border/60 pb-4 last:border-b-0 last:pb-0">
                <p className="text-sm font-semibold text-foreground">{item.question}</p>
                <p className="text-sm leading-relaxed text-foreground/90">{item.response.answer}</p>
                {item.response.limitations_note && (
                  <p className="text-xs text-muted-foreground">
                    Catatan batas data: {item.response.limitations_note}
                  </p>
                )}
                {item.response.evidence_refs.length > 0 && (
                  <p className="font-mono text-xs text-muted-foreground">
                    Bukti: {item.response.evidence_refs.join(', ')}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
