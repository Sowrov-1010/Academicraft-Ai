import React from 'react';
import katex from 'katex';

interface Props {
  content: string;
  className?: string;
}

function renderKatexMarkup(expr: string, displayMode: boolean): string {
  try {
    return katex.renderToString(expr.trim(), {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
    });
  } catch {
    return expr;
  }
}

function renderInlineTokens(text: string, keyPrefix: string): React.ReactNode[] {
  // Split on inline math $...$, bold **...**, italic *...*, inline code `...`
  const tokenRegex = /(\$\$[^$]+\$\$|\$[^$\n]+\$|\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`\n]+`)/g;
  const parts = text.split(tokenRegex);

  return parts.map((part, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (!part) return null;

    if (part.startsWith('$$') && part.endsWith('$$')) {
      const math = part.slice(2, -2);
      return (
        <span
          key={key}
          className="block my-2 overflow-x-auto text-center"
          dangerouslySetInnerHTML={{ __html: renderKatexMarkup(math, true) }}
        />
      );
    }

    if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
      const math = part.slice(1, -1);
      return (
        <span
          key={key}
          className="inline-block align-middle mx-0.5"
          dangerouslySetInnerHTML={{ __html: renderKatexMarkup(math, false) }}
        />
      );
    }

    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={key} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }

    if (part.startsWith('*') && part.endsWith('*')) {
      return (
        <em key={key} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }

    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={key}
          className="font-academic-mono text-[0.88em] bg-slate-100 text-slate-800 px-1 py-0.5 rounded"
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    return <React.Fragment key={key}>{part}</React.Fragment>;
  });
}

function isTableDivider(line: string): boolean {
  return /^\s*\|?(\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?\s*$/.test(line);
}

function parseTableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

export const RichAcademicRenderer: React.FC<Props> = ({ content, className = '' }) => {
  if (!content || !content.trim()) {
    return (
      <p className="text-slate-400 italic text-sm">
        No prose drafted yet for this section. Use AI Draft or begin typing in the canvas editor.
      </p>
    );
  }

  // First extract multi-line $$...$$ display blocks so they don't get broken by line splitting
  const blocks: React.ReactNode[] = [];
  const segments = content.split(/(\$\$[\s\S]*?\$\$)/g);

  segments.forEach((segment, segIdx) => {
    if (!segment) return;
    if (segment.startsWith('$$') && segment.endsWith('$$')) {
      const math = segment.slice(2, -2);
      blocks.push(
        <div
          key={`math-${segIdx}`}
          className="my-3 py-1.5 overflow-x-auto text-center"
          dangerouslySetInnerHTML={{ __html: renderKatexMarkup(math, true) }}
        />
      );
      return;
    }

    const lines = segment.split('\n');
    let i = 0;
    while (i < lines.length) {
      const line = lines[i].trim();

      if (!line) {
        i += 1;
        continue;
      }

      // Markdown table
      if (
        line.includes('|') &&
        i + 1 < lines.length &&
        isTableDivider(lines[i + 1])
      ) {
        const headers = parseTableCells(line);
        const rows: string[][] = [];
        i += 2;
        while (i < lines.length && lines[i].trim().includes('|')) {
          rows.push(parseTableCells(lines[i]));
          i += 1;
        }
        blocks.push(
          <div key={`tbl-${segIdx}-${i}`} className="my-3 overflow-x-auto">
            <table className="w-full border-collapse text-[12.5px] leading-snug border border-slate-300">
              <thead>
                <tr className="bg-slate-100">
                  {headers.map((h, hIdx) => (
                    <th
                      key={hIdx}
                      className="border border-slate-300 px-2.5 py-1.5 text-left font-semibold text-slate-900"
                    >
                      {renderInlineTokens(h, `th-${segIdx}-${i}-${hIdx}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, rIdx) => (
                  <tr key={rIdx} className={rIdx % 2 === 1 ? 'bg-slate-50/60' : 'bg-white'}>
                    {headers.map((_, cIdx) => (
                      <td key={cIdx} className="border border-slate-300 px-2.5 py-1.5 text-slate-800">
                        {renderInlineTokens(row[cIdx] || '', `td-${segIdx}-${i}-${rIdx}-${cIdx}`)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
        continue;
      }

      // Subheadings
      if (line.startsWith('### ')) {
        blocks.push(
          <h4 key={`h4-${segIdx}-${i}`} className="text-[14px] font-semibold text-slate-900 mt-3.5 mb-1">
            {renderInlineTokens(line.slice(4), `h4t-${segIdx}-${i}`)}
          </h4>
        );
        i += 1;
        continue;
      }
      if (line.startsWith('## ')) {
        blocks.push(
          <h3 key={`h3-${segIdx}-${i}`} className="text-[15px] font-semibold text-slate-900 mt-4 mb-1.5">
            {renderInlineTokens(line.slice(3), `h3t-${segIdx}-${i}`)}
          </h3>
        );
        i += 1;
        continue;
      }

      // Bullet list
      if (/^[-*]\s+/.test(line)) {
        const items: string[] = [];
        while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
          items.push(lines[i].trim().replace(/^[-*]\s+/, ''));
          i += 1;
        }
        blocks.push(
          <ul key={`ul-${segIdx}-${i}`} className="list-disc pl-5 my-2 space-y-1 text-[13.5px] leading-[1.65] text-slate-800">
            {items.map((item, idx) => (
              <li key={idx}>{renderInlineTokens(item, `uli-${segIdx}-${i}-${idx}`)}</li>
            ))}
          </ul>
        );
        continue;
      }

      // Numbered list
      if (/^\d+\.\s+/.test(line)) {
        const items: string[] = [];
        while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
          items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
          i += 1;
        }
        blocks.push(
          <ol key={`ol-${segIdx}-${i}`} className="list-decimal pl-5 my-2 space-y-1 text-[13.5px] leading-[1.65] text-slate-800">
            {items.map((item, idx) => (
              <li key={idx}>{renderInlineTokens(item, `oli-${segIdx}-${i}-${idx}`)}</li>
            ))}
          </ol>
        );
        continue;
      }

      // Standard paragraph
      blocks.push(
        <p key={`p-${segIdx}-${i}`} className="text-[13.5px] leading-[1.7] text-slate-800 my-2 text-justify">
          {renderInlineTokens(line, `pt-${segIdx}-${i}`)}
        </p>
      );
      i += 1;
    }
  });

  return <div className={className}>{blocks}</div>;
};
