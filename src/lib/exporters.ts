import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  PageBreak,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { AcademicDocument } from '../types';

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function sanitizeFilename(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 60) || 'academic_report'
  );
}

// --- 1. Markdown (.md) Export ---
export function exportToMarkdown(doc: AcademicDocument): void {
  const m = doc.metadata;
  const lines: string[] = [
    `# ${m.title || 'Untitled Academic Document'}`,
    '',
    `- **Institution:** ${m.institution}`,
    `- **Course:** ${m.courseCode} — ${m.courseName}`,
    m.experimentNo ? `- **Experiment:** ${m.experimentNo}` : '',
    `- **Submitted To:** ${m.instructorName}${m.instructorDesignation ? `, ${m.instructorDesignation}` : ''}`,
    `- **Submitted By:** ${m.studentName} (ID: ${m.studentId})`,
    `- **Department & Section:** ${m.department} · ${m.sectionBatch}`,
    `- **Date of Submission:** ${m.submissionDate}`,
    '',
    '---',
    '',
  ].filter(Boolean);

  doc.sections.forEach((sec, idx) => {
    lines.push(`## ${idx + 1}. ${sec.title}`);
    lines.push('');
    lines.push(sec.content || '_No content drafted._');
    if (sec.imageCaption) {
      lines.push('');
      lines.push(`> *Figure ${idx + 1}: ${sec.imageCaption}*`);
    }
    lines.push('');
  });

  if (doc.references.length > 0) {
    lines.push(`## References (${doc.citationStyle})`);
    lines.push('');
    doc.references.forEach((ref) => lines.push(`- ${ref}`));
    lines.push('');
  }

  const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
  triggerBlobDownload(blob, `${sanitizeFilename(m.title)}.md`);
}

// --- 2. LaTeX (.tex) Export ---
function escapeLatexText(str: string): string {
  // Preserve inline $...$ and $$...$$ math blocks while escaping plain text
  const parts = str.split(/(\$\$[\s\S]*?\$\$|\$[^$\n]+\$)/g);
  return parts
    .map((part) => {
      if (part.startsWith('$')) return part;
      return part
        .replace(/\\/g, '\\textbackslash{}')
        .replace(/&/g, '\\&')
        .replace(/%/g, '\\%')
        .replace(/#/g, '\\#')
        .replace(/_/g, '\\_')
        .replace(/\{/g, '\\{')
        .replace(/\}/g, '\\}');
    })
    .join('');
}

export function exportToLatex(doc: AcademicDocument): void {
  const m = doc.metadata;
  const docTypeLabel = doc.category === 'lab_report' ? 'Laboratory Report' : 'Academic Assignment';

  const bodySections = doc.sections
    .map((sec, idx) => {
      const converted = sec.content
        .replace(/^### (.+)$/gm, (_, t) => `\\subsection*{${escapeLatexText(t)}}`)
        .replace(/^## (.+)$/gm, (_, t) => `\\subsection*{${escapeLatexText(t)}}`)
        .replace(/\*\*([^*]+)\*\*/g, (_, t) => `\\textbf{${escapeLatexText(t)}}`)
        .replace(/\*([^*]+)\*/g, (_, t) => `\\textit{${escapeLatexText(t)}}`);

      const lines = converted.split('\n').map((line) => {
        if (/^[-*]\s+/.test(line.trim())) {
          return `\\item ${escapeLatexText(line.trim().replace(/^[-*]\s+/, ''))}`;
        }
        return escapeLatexText(line);
      });

      return `\\section{${escapeLatexText(sec.title)}}\n${lines.join('\n')}${
        sec.imageCaption
          ? `\n\\begin{center}\\textit{Figure ${idx + 1}: ${escapeLatexText(sec.imageCaption)}}\\end{center}`
          : ''
      }\n`;
    })
    .join('\n');

  const bibBlock =
    doc.references.length > 0
      ? `\\begin{thebibliography}{9}\n${doc.references
          .map((r, i) => `\\bibitem{ref${i + 1}} ${escapeLatexText(r)}`)
          .join('\n')}\n\\end{thebibliography}`
      : '';

  const tex = `\\documentclass[12pt,a4paper]{article}
\\usepackage[margin=1in]{geometry}
\\usepackage{amsmath,amssymb}
\\usepackage{graphicx}
\\usepackage{booktabs}
\\usepackage{hyperref}

\\begin{document}

\\begin{titlepage}
  \\centering
  \\vspace*{1.5cm}
  {\\Large \\textbf{${escapeLatexText(m.institution)}}}\\\\[0.4cm]
  {\\large Department of ${escapeLatexText(m.department)}}\\\\[1.5cm]
  {\\small \\textsc{${docTypeLabel} · ${escapeLatexText(m.courseCode)}}}\\\\[0.3cm]
  {\\large \\textbf{${escapeLatexText(m.courseName)}}}\\\\[0.8cm]
  \\rule{\\linewidth}{0.6pt}\\\\[0.6cm]
  {\\LARGE \\textbf{${escapeLatexText(m.title)}}}\\\\[0.4cm]
  ${m.experimentNo ? `{\\large ${escapeLatexText(m.experimentNo)}}\\\\[0.3cm]` : ''}
  \\rule{\\linewidth}{0.6pt}\\\\[2cm]
  \\begin{tabular}{ll}
    \\textbf{Submitted To:} & ${escapeLatexText(m.instructorName)} (${escapeLatexText(m.instructorDesignation)}) \\\\
    \\textbf{Submitted By:} & ${escapeLatexText(m.studentName)} \\\\
    \\textbf{Student ID:} & ${escapeLatexText(m.studentId)} \\\\
    \\textbf{Section / Batch:} & ${escapeLatexText(m.sectionBatch)} \\\\
    \\textbf{Submission Date:} & ${escapeLatexText(m.submissionDate)} \\\\
  \\end{tabular}
  \\vfill
\\end{titlepage}

${bodySections}

${bibBlock}

\\end{document}
`;

  const blob = new Blob([tex], { type: 'application/x-tex;charset=utf-8' });
  triggerBlobDownload(blob, `${sanitizeFilename(m.title)}.tex`);
}

// --- 3. Microsoft Word (.docx) Export ---
function parseMarkdownParagraphsForDocx(content: string): (Paragraph | Table)[] {
  const nodes: (Paragraph | Table)[] = [];
  const lines = content.split('\n');
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i += 1;
      continue;
    }

    // Markdown Table
    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      /^\s*\|?(\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?\s*$/.test(lines[i + 1])
    ) {
      const parseCells = (row: string) =>
        row
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());

      const headers = parseCells(line);
      const dataRows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim().includes('|')) {
        dataRows.push(parseCells(lines[i]));
        i += 1;
      }

      const tableRows = [
        new TableRow({
          children: headers.map(
            (h) =>
              new TableCell({
                shading: { fill: 'F1F5F9' },
                children: [
                  new Paragraph({
                    children: [new TextRun({ text: h, bold: true, size: 20 })],
                  }),
                ],
              })
          ),
        }),
        ...dataRows.map(
          (r) =>
            new TableRow({
              children: headers.map(
                (_, cIdx) =>
                  new TableCell({
                    children: [
                      new Paragraph({
                        children: [new TextRun({ text: r[cIdx] || '', size: 20 })],
                      }),
                    ],
                  })
              ),
            })
        ),
      ];

      nodes.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: tableRows,
        })
      );
      nodes.push(new Paragraph({ text: '' }));
      continue;
    }

    if (line.startsWith('### ') || line.startsWith('## ')) {
      nodes.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 180, after: 80 },
          children: [new TextRun({ text: line.replace(/^#{2,3}\s+/, ''), bold: true, size: 24 })],
        })
      );
      i += 1;
      continue;
    }

    if (/^[-*]\s+/.test(line)) {
      nodes.push(
        new Paragraph({
          bullet: { level: 0 },
          spacing: { after: 60 },
          children: [new TextRun({ text: line.replace(/^[-*]\s+/, '').replace(/\*\*/g, ''), size: 22 })],
        })
      );
      i += 1;
      continue;
    }

    nodes.push(
      new Paragraph({
        spacing: { after: 120 },
        children: [new TextRun({ text: line.replace(/\*\*/g, ''), size: 22 })],
      })
    );
    i += 1;
  }

  return nodes;
}

export async function exportToDocx(docItem: AcademicDocument): Promise<void> {
  const m = docItem.metadata;
  const docTypeLabel = docItem.category === 'lab_report' ? 'LABORATORY REPORT' : 'ACADEMIC ASSIGNMENT';

  const coverChildren: (Paragraph | Table)[] = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 400, after: 120 },
      children: [new TextRun({ text: m.institution.toUpperCase(), bold: true, size: 32, color: '0F172A' })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 400 },
      children: [new TextRun({ text: `Department of ${m.department}`, size: 24, color: '475569' })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 400, after: 120 },
      children: [new TextRun({ text: `${docTypeLabel} · ${m.courseCode}`, bold: true, size: 22, color: '1D4ED8' })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 280 },
      children: [new TextRun({ text: m.courseName, size: 26, color: '334155' })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      border: {
        top: { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1' },
        bottom: { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1' },
      },
      spacing: { before: 240, after: 240 },
      children: [new TextRun({ text: m.title, bold: true, size: 36, color: '0F172A' })],
    }),
    ...(m.experimentNo
      ? [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 400 },
            children: [new TextRun({ text: m.experimentNo, italics: true, size: 24, color: '475569' })],
          }),
        ]
      : []),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        ['Submitted To', `${m.instructorName}${m.instructorDesignation ? ` — ${m.instructorDesignation}` : ''}`],
        ['Submitted By', m.studentName],
        ['Student ID / Roll', m.studentId],
        ['Section / Batch', m.sectionBatch],
        ['Date of Submission', m.submissionDate],
      ].map(
        ([label, val]) =>
          new TableRow({
            children: [
              new TableCell({
                shading: { fill: 'F8FAFC' },
                children: [new Paragraph({ children: [new TextRun({ text: label, bold: true, size: 22 })] })],
              }),
              new TableCell({
                children: [new Paragraph({ children: [new TextRun({ text: val || '—', size: 22 })] })],
              }),
            ],
          })
      ),
    }),
    new Paragraph({ children: [new PageBreak()] }),
  ];

  const sectionChildren: (Paragraph | Table)[] = [];
  docItem.sections.forEach((sec, idx) => {
    sectionChildren.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 280, after: 140 },
        children: [new TextRun({ text: `${idx + 1}. ${sec.title}`, bold: true, size: 28, color: '0F172A' })],
      })
    );
    sectionChildren.push(...parseMarkdownParagraphsForDocx(sec.content));
    if (sec.imageCaption) {
      sectionChildren.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 120, after: 180 },
          children: [new TextRun({ text: `Figure ${idx + 1}: ${sec.imageCaption}`, italics: true, size: 20, color: '475569' })],
        })
      );
    }
  });

  if (docItem.references.length > 0) {
    sectionChildren.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 280, after: 140 },
        children: [new TextRun({ text: `References (${docItem.citationStyle})`, bold: true, size: 28, color: '0F172A' })],
      })
    );
    docItem.references.forEach((ref) => {
      sectionChildren.push(
        new Paragraph({
          spacing: { after: 100 },
          children: [new TextRun({ text: ref, size: 21 })],
        })
      );
    });
  }

  const wordDoc = new Document({
    sections: [
      {
        properties: {},
        children: [...coverChildren, ...sectionChildren],
      },
    ],
  });

  const blob = await Packer.toBlob(wordDoc);
  triggerBlobDownload(blob, `${sanitizeFilename(m.title)}.docx`);
}

// --- 4. Pixel-Perfect A4 PDF Export via Print Engine ---
export function exportToPdfPrint(): void {
  window.print();
}
