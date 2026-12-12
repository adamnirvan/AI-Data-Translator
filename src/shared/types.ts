import { z } from 'zod';

export type ColumnInferredType =
  | 'identifier'
  | 'numeric'
  | 'date'
  | 'boolean'
  | 'categorical'
  | 'string'
  | 'unknown';

export interface NumericStats {
  count: number;
  sum: number;
  min: number;
  max: number;
  mean: number;
  median: number;
  q1: number;
  q3: number;
  outlierCount: number;
  outlierSamples: number[];
}

export interface DateRangeStats {
  validCount: number;
  min: string;
  max: string;
  granularity: 'day' | 'month' | 'year';
  distinctPeriods: number;
}

export interface CategoryStatItem {
  value: string;
  count: number;
  percentage: number;
}

export interface ColumnProfile {
  name: string;
  inferredType: ColumnInferredType;
  missingCount: number;
  missingRate: number;
  distinctCount: number;
  isAmbiguous: boolean;
  ambiguityReason?: string;
  sampleValues: string[];
  numericStats?: NumericStats;
  dateRange?: DateRangeStats;
  topCategories?: CategoryStatItem[];
}

export interface DataQualityIssue {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  column?: string;
  title: string;
  description: string;
  affectedCount: number;
}

export interface ComputedMetric {
  id: string;
  label: string;
  value: string;
  rawValue: number | string;
  unit?: string;
}

export interface ChartDataPoint {
  label: string;
  value: number;
  formattedValue: string;
  count?: number;
}

export interface ChartSeriesSpec {
  id: string;
  type: 'bar' | 'line';
  title: string;
  subtitle: string;
  xLabel: string;
  yLabel: string;
  sourceMetricIds: string[];
  data: ChartDataPoint[];
}

export interface ParsedDatasetPayload {
  datasetId: string;
  fileName: string;
  fileSize: number;
  format: 'csv' | 'xlsx';
  sheetNames: string[];
  activeSheet: string;
  rowCount: number;
  columnCount: number;
  hasValidTimeDimension: boolean;
  duplicateRowCount: number;
  columns: ColumnProfile[];
  sampleRows: Record<string, string | number | boolean | null>[];
  qualityIssues: DataQualityIssue[];
  computedMetrics: ComputedMetric[];
  availableDiagrams: ChartSeriesSpec[];
}

export type NarrativeLength = 'singkat' | 'standar' | 'detail';
export type AudienceType = 'umum' | 'manajerial' | 'teknis';

export interface ClarificationInput {
  datasetContextNote?: string;
  columnDescriptions: Record<string, string>;
  narrativeLength: NarrativeLength;
  audience: AudienceType;
  includeDiagram: boolean;
}

export const FindingSchema = z.object({
  type: z.enum(['descriptive', 'analytical', 'data_quality']),
  title: z.string().min(1),
  explanation: z.string().min(1),
  evidence_refs: z.array(z.string()).default([]),
});

export const SupportingStatisticSchema = z.object({
  label: z.string().min(1),
  value: z.string().min(1),
  source: z.string().min(1),
});

export const InterpretationResultSchema = z.object({
  dataset_understanding: z.object({
    proposed_type: z.string().min(1),
    purpose: z.string().min(1),
    confidence: z.enum(['high', 'medium', 'low']),
    assumptions: z.array(z.string()).default([]),
  }),
  narrative: z.object({
    title: z.string().min(1),
    descriptive_paragraphs: z.array(z.string().min(1)).min(1),
    analytical_paragraphs: z.array(z.string().min(1)).default([]),
    closing_summary: z.string().min(1),
  }),
  supporting_statistics: z.array(SupportingStatisticSchema).default([]),
  findings: z.array(FindingSchema).default([]),
  limitations: z.array(z.string()).default([]),
  clarification_questions: z.array(z.string()).default([]),
  recommended_diagram_id: z.string().nullable().optional(),
  diagram_caption: z.string().nullable().optional(),
});

export type InterpretationResult = z.infer<typeof InterpretationResultSchema>;

export interface InterpretResponsePayload {
  interpretation: InterpretationResult;
  selectedDiagram: ChartSeriesSpec | null;
  availableDiagrams: ChartSeriesSpec[];
}

export interface AskDatasetResponsePayload {
  answer: string;
  evidence_refs: string[];
  limitations_note?: string;
}

export interface DemoDatasetMeta {
  id: string;
  title: string;
  domain: string;
  description: string;
  fileName: string;
  format: 'csv' | 'xlsx';
  highlights: string;
}
