import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import type { ChartSeriesSpec } from '../shared/types.ts';

interface DiagramPanelProps {
  diagrams: ChartSeriesSpec[];
  initialDiagramId?: string | null;
  caption?: string | null;
}

function formatAxisCompact(val: number): string {
  if (Math.abs(val) >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(1)}M`;
  if (Math.abs(val) >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}Jt`;
  if (Math.abs(val) >= 1_000) return `${(val / 1_000).toFixed(0)}Rb`;
  return String(val);
}

export function DiagramPanel({
  diagrams,
  initialDiagramId,
  caption,
}: DiagramPanelProps) {
  const [selectedId, setSelectedId] = useState<string>(
    initialDiagramId && diagrams.some((d) => d.id === initialDiagramId)
      ? initialDiagramId
      : diagrams[0]?.id ?? ''
  );

  if (diagrams.length === 0) return null;

  const active = diagrams.find((d) => d.id === selectedId) ?? diagrams[0];
  const chartConfig: ChartConfig = {
    value: {
      label: active.yLabel,
      color: 'var(--chart-1)',
    },
  };

  return (
    <Card className="shadow-none border-border bg-card">
      <CardHeader className="space-y-3 pb-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">
              Visualisasi Pendukung · Dihitung Deterministik
            </p>
            <CardTitle className="font-editorial text-xl font-medium text-foreground">
              {active.title}
            </CardTitle>
            <CardDescription>{active.subtitle}</CardDescription>
          </div>

          {diagrams.length > 1 && (
            <div
              role="group"
              aria-label="Pilih tampilan diagram"
              className="flex flex-wrap items-center gap-1.5"
            >
              {diagrams.map((d, idx) => {
                const isSelected = d.id === active.id;
                return (
                  <Button
                    key={d.id}
                    type="button"
                    size="xs"
                    variant={isSelected ? 'default' : 'outline'}
                    onClick={() => setSelectedId(d.id)}
                  >
                    Diagram {idx + 1}
                  </Button>
                );
              })}
            </div>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div data-testid="diagram-chart-container" className="w-full">
          <ChartContainer config={chartConfig} className="h-[280px] w-full">
            {active.type === 'line' ? (
              <LineChart
                data={active.data}
                margin={{ top: 12, right: 16, left: 8, bottom: 12 }}
              >
                <CartesianGrid vertical={false} strokeDasharray="3 3" />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                  tick={{ fontSize: 12 }}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  width={60}
                  tickFormatter={formatAxisCompact}
                  tick={{ fontSize: 12 }}
                />
                <ChartTooltip
                  content={
                    <ChartTooltipContent
                      formatter={(val) =>
                        new Intl.NumberFormat('id-ID').format(Number(val))
                      }
                    />
                  }
                />
                <Line
                  type="monotone"
                  dataKey="value"
                  stroke="var(--color-value)"
                  strokeWidth={2.25}
                  dot={{ r: 3.5, fill: 'var(--color-value)' }}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            ) : (
              <BarChart
                data={active.data}
                margin={{ top: 12, right: 16, left: 8, bottom: 20 }}
              >
                <CartesianGrid vertical={false} strokeDasharray="3 3" />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                  tick={{ fontSize: 11 }}
                  interval={0}
                  angle={active.data.length > 5 ? -18 : 0}
                  textAnchor={active.data.length > 5 ? 'end' : 'middle'}
                  height={active.data.length > 5 ? 54 : 30}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  width={60}
                  tickFormatter={formatAxisCompact}
                  tick={{ fontSize: 12 }}
                />
                <ChartTooltip
                  content={
                    <ChartTooltipContent
                      formatter={(val) =>
                        new Intl.NumberFormat('id-ID').format(Number(val))
                      }
                    />
                  }
                />
                <Bar
                  dataKey="value"
                  fill="var(--color-value)"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            )}
          </ChartContainer>
        </div>

        <div className="flex flex-col gap-1 border-t border-border pt-3 text-xs text-muted-foreground">
          {caption && <p className="text-foreground/85">{caption}</p>}
          <p className="font-mono">
            Sumber metrik: {active.sourceMetricIds.join(', ')}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
