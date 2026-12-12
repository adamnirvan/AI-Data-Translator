import { Button } from '@/components/ui/button';

export type AppStage = 'upload' | 'preview' | 'result' | 'ask';

interface TopNavProps {
  activeStage: AppStage;
  hasDataset: boolean;
  hasResult: boolean;
  onNavigate: (stage: AppStage) => void;
  onReset: () => void;
}

export function TopNav({
  activeStage,
  hasDataset,
  hasResult,
  onNavigate,
  onReset,
}: TopNavProps) {
  const navItems: Array<{ id: AppStage; label: string; enabled: boolean }> = [
    { id: 'upload', label: 'Unggah Data', enabled: true },
    { id: 'preview', label: 'Pratinjau & Skema', enabled: hasDataset },
    { id: 'result', label: 'Hasil Narasi', enabled: hasResult },
    { id: 'ask', label: 'Tanya Dataset', enabled: hasDataset },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
        <button
          type="button"
          onClick={() => onNavigate('upload')}
          className="font-editorial text-lg font-semibold tracking-tight text-foreground whitespace-nowrap shrink-0 cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
        >
          AI Data Translator
        </button>

        <nav
          aria-label="Navigasi tahapan analisis"
          className="hidden md:flex items-center gap-6"
        >
          {navItems.map((item) => {
            const isActive = activeStage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={!item.enabled}
                onClick={() => item.enabled && onNavigate(item.id)}
                className={`relative py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm ${
                  isActive
                    ? 'text-primary'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[15px] h-0.5 bg-primary"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          {hasDataset ? (
            <Button
              variant="outline"
              size="sm"
              onClick={onReset}
              className="whitespace-nowrap shrink-0"
            >
              Dataset Baru
            </Button>
          ) : (
            <Button
              size="sm"
              onClick={() => {
                const el = document.getElementById('dataset-file-input');
                el?.click();
              }}
              className="whitespace-nowrap shrink-0"
            >
              Pilih File
            </Button>
          )}
        </div>
      </div>

      {/* Compact mobile stage navigation */}
      <nav
        aria-label="Navigasi tahapan seluler"
        className="flex md:hidden items-center gap-4 overflow-x-auto border-t border-border/60 px-4 py-2"
      >
        {navItems.map((item) => {
          const isActive = activeStage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              disabled={!item.enabled}
              onClick={() => item.enabled && onNavigate(item.id)}
              className={`text-xs font-medium whitespace-nowrap shrink-0 py-1 disabled:opacity-40 ${
                isActive ? 'text-primary underline underline-offset-4' : 'text-muted-foreground'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
