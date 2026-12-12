import type {
  InterpretResponsePayload,
  ParsedDatasetPayload,
} from '../shared/types.ts';

export function buildMarkdownReport(
  dataset: ParsedDatasetPayload,
  result: InterpretResponsePayload
): string {
  const { interpretation, selectedDiagram } = result;
  const lines: string[] = [];

  lines.push(`# ${interpretation.narrative.title}`);
  lines.push('');
  lines.push(
    `**Sumber:** ${dataset.fileName} (${dataset.activeSheet}) · ${dataset.rowCount.toLocaleString('id-ID')} baris · ${dataset.columnCount} kolom`
  );
  lines.push(
    `**Jenis Dataset:** ${interpretation.dataset_understanding.proposed_type} (Keyakinan: ${interpretation.dataset_understanding.confidence})`
  );
  lines.push(`**Dugaan Tujuan:** ${interpretation.dataset_understanding.purpose}`);
  lines.push('');

  lines.push('## Gambaran Deskriptif');
  for (const p of interpretation.narrative.descriptive_paragraphs) {
    lines.push(p);
    lines.push('');
  }

  if (interpretation.narrative.analytical_paragraphs.length > 0) {
    lines.push('## Analisis & Pola Teridentifikasi');
    for (const p of interpretation.narrative.analytical_paragraphs) {
      lines.push(p);
      lines.push('');
    }
  }

  lines.push('## Simpulan');
  lines.push(interpretation.narrative.closing_summary);
  lines.push('');

  if (interpretation.supporting_statistics.length > 0) {
    lines.push('## Statistik Pendukung');
    for (const stat of interpretation.supporting_statistics) {
      lines.push(`- **${stat.label}:** ${stat.value} *(sumber: \`${stat.source}\`)*`);
    }
    lines.push('');
  }

  if (selectedDiagram) {
    lines.push(`## Diagram Pendukung: ${selectedDiagram.title}`);
    if (interpretation.diagram_caption) {
      lines.push(interpretation.diagram_caption);
    }
    for (const pt of selectedDiagram.data) {
      lines.push(`- ${pt.label}: ${pt.formattedValue}`);
    }
    lines.push('');
  }

  if (interpretation.findings.length > 0) {
    lines.push('## Temuan Terverifikasi');
    for (const f of interpretation.findings) {
      const refs = f.evidence_refs.length > 0 ? ` [${f.evidence_refs.join(', ')}]` : '';
      lines.push(`- **[${f.type}] ${f.title}:** ${f.explanation}${refs}`);
    }
    lines.push('');
  }

  if (interpretation.dataset_understanding.assumptions.length > 0) {
    lines.push('## Asumsi');
    for (const a of interpretation.dataset_understanding.assumptions) {
      lines.push(`- ${a}`);
    }
    lines.push('');
  }

  if (interpretation.limitations.length > 0) {
    lines.push('## Keterbatasan Analisis');
    for (const l of interpretation.limitations) {
      lines.push(`- ${l}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}
