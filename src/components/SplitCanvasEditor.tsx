import React, { useRef, useState } from 'react';
import {
  Bold,
  BookOpen,
  Download,
  FileCode2,
  FileText,
  Image as ImageIcon,
  Italic,
  List,
  Loader2,
  Lock,
  Printer,
  RefreshCw,
  Sigma,
  SlidersHorizontal,
  Table as TableIcon,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import {
  AcademicDocument,
  CitationStyle,
  FontChoice,
  RewriteAction,
} from '../types';
import { CoverPagePreview } from './CoverPagePreview';
import { RichAcademicRenderer } from './RichAcademicRenderer';
import {
  exportToDocx,
  exportToLatex,
  exportToMarkdown,
  exportToPdfPrint,
} from '../lib/exporters';

interface Props {
  document: AcademicDocument;
  onChange: (updater: (prev: AcademicDocument) => AcademicDocument) => void;
  canExportClean: boolean;
  onOpenPaywall: () => void;
  onTokensUsed: (tokens: number) => void;
}

export const SplitCanvasEditor: React.FC<Props> = ({
  document: docItem,
  onChange,
  canExportClean,
  onOpenPaywall,
  onTokensUsed,
}) => {
  const [activeSectionId, setActiveSectionId] = useState<string>(
    docItem.sections[0]?.id || ''
  );
  const [loadingSectionId, setLoadingSectionId] = useState<string | null>(null);
  const [rewritingAction, setRewritingAction] = useState<RewriteAction | null>(null);
  const [mediaLoadingId, setMediaLoadingId] = useState<string | null>(null);
  const [citationsLoading, setCitationsLoading] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [zoomScale, setZoomScale] = useState<number>(0.72);
  const textareaRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});

  const activeSection =
    docItem.sections.find((s) => s.id === activeSectionId) || docItem.sections[0];

  const fontClass =
    docItem.fontFamily === 'serif'
      ? 'font-academic-serif'
      : docItem.fontFamily === 'mono'
      ? 'font-academic-mono'
      : 'font-academic-sans';

  const handleDraftSection = async (sectionId: string) => {
    const target = docItem.sections.find((s) => s.id === sectionId);
    if (!target) return;
    setLoadingSectionId(sectionId);
    setEditorError(null);
    try {
      const res = await fetch('/api/ai/draft-section', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sectionTitle: target.title,
          documentTitle: docItem.metadata.title,
          courseName: docItem.metadata.courseName,
          category: docItem.category,
          burstinessLevel: docItem.burstinessLevel,
          existingOutline: docItem.sections.map((s) => s.title),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to draft section');
      onTokensUsed(Number(json.tokensEstimated || 250));

      onChange((prev) => ({
        ...prev,
        tokensUsed: (prev.tokensUsed || 0) + Number(json.tokensEstimated || 250),
        sections: prev.sections.map((s) =>
          s.id === sectionId ? { ...s, content: json.content } : s
        ),
      }));
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : 'Section draft failed');
    } finally {
      setLoadingSectionId(null);
    }
  };

  const handleRewrite = async (action: RewriteAction) => {
    if (!activeSection) return;
    const textarea = textareaRefs.current[activeSection.id];
    const selStart = textarea?.selectionStart ?? 0;
    const selEnd = textarea?.selectionEnd ?? 0;
    const hasSelection = selEnd > selStart;
    const sourceText = hasSelection
      ? activeSection.content.slice(selStart, selEnd)
      : activeSection.content;

    if (!sourceText.trim()) {
      setEditorError('Draft or enter text in the active section before rewriting.');
      return;
    }

    setRewritingAction(action);
    setEditorError(null);
    try {
      const res = await fetch('/api/ai/rewrite-text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: sourceText,
          action,
          burstinessLevel: docItem.burstinessLevel,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Rewrite failed');
      onTokensUsed(Number(json.tokensEstimated || 120));

      const updatedContent = hasSelection
        ? activeSection.content.slice(0, selStart) +
          json.rewritten +
          activeSection.content.slice(selEnd)
        : json.rewritten;

      onChange((prev) => ({
        ...prev,
        tokensUsed: (prev.tokensUsed || 0) + Number(json.tokensEstimated || 120),
        sections: prev.sections.map((s) =>
          s.id === activeSection.id ? { ...s, content: updatedContent } : s
        ),
      }));
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : 'Tone rewrite failed');
    } finally {
      setRewritingAction(null);
    }
  };

  const handleFetchVisual = async (sectionId: string, preferDiagram: boolean) => {
    const target = docItem.sections.find((s) => s.id === sectionId);
    if (!target) return;
    setMediaLoadingId(sectionId);
    setEditorError(null);
    try {
      const res = await fetch('/api/media/fetch-visual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: docItem.metadata.title,
          sectionTitle: target.title,
          preferDiagram,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Visual retrieval failed');
      if (json.tokensEstimated) onTokensUsed(Number(json.tokensEstimated));

      onChange((prev) => ({
        ...prev,
        sections: prev.sections.map((s) =>
          s.id === sectionId
            ? {
                ...s,
                imageUrl: json.imageUrl,
                imageCaption: json.caption,
                imageAttribution: json.attribution,
              }
            : s
        ),
      }));
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : 'Failed to fetch diagram');
    } finally {
      setMediaLoadingId(null);
    }
  };

  const handleFileUpload = (sectionId: string, file: File) => {
    if (!file.type.startsWith('image/')) {
      setEditorError('Please upload a valid .jpg, .png, or .svg image file.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      onChange((prev) => ({
        ...prev,
        sections: prev.sections.map((s) =>
          s.id === sectionId
            ? {
                ...s,
                imageUrl: dataUrl,
                imageCaption: file.name.replace(/\.[^.]+$/, ''),
                imageAttribution: 'Author Uploaded Figure',
              }
            : s
        ),
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateCitations = async () => {
    setCitationsLoading(true);
    setEditorError(null);
    try {
      const res = await fetch('/api/ai/citations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: docItem.metadata.title,
          courseName: docItem.metadata.courseName,
          style: docItem.citationStyle,
          topics: docItem.sections.map((s) => s.title),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Citation generation failed');
      onTokensUsed(Number(json.tokensEstimated || 150));

      onChange((prev) => ({
        ...prev,
        tokensUsed: (prev.tokensUsed || 0) + Number(json.tokensEstimated || 150),
        references: json.references || [],
      }));
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : 'Citations failed');
    } finally {
      setCitationsLoading(false);
    }
  };

  const insertFormatting = (snippet: string) => {
    if (!activeSection) return;
    const textarea = textareaRefs.current[activeSection.id];
    const start = textarea?.selectionStart ?? activeSection.content.length;
    const end = textarea?.selectionEnd ?? activeSection.content.length;
    const nextContent =
      activeSection.content.slice(0, start) + snippet + activeSection.content.slice(end);
    onChange((prev) => ({
      ...prev,
      sections: prev.sections.map((s) =>
        s.id === activeSection.id ? { ...s, content: nextContent } : s
      ),
    }));
  };

  const handleExport = async (format: 'pdf' | 'docx' | 'latex' | 'md') => {
    if (format === 'md') {
      exportToMarkdown(docItem);
      return;
    }
    if (!canExportClean) {
      onOpenPaywall();
      return;
    }
    if (format === 'pdf') {
      exportToPdfPrint();
      return;
    }
    if (format === 'latex') {
      exportToLatex(docItem);
      return;
    }
    if (format === 'docx') {
      setExportingDocx(true);
      try {
        await exportToDocx(docItem);
      } finally {
        setExportingDocx(false);
      }
    }
  };

  return (
    <div className="space-y-4">
      {/* Studio Utility & Export Bar */}
      <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-4 no-print">
        <div className="flex flex-wrap items-center gap-4">
          {/* Font Selector (FR-5.2) */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-500">Typography:</span>
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
              {(
                [
                  { id: 'serif', label: 'Academic Serif' },
                  { id: 'sans', label: 'Modern Sans' },
                  { id: 'mono', label: 'Technical Mono' },
                ] as { id: FontChoice; label: string }[]
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onChange((prev) => ({ ...prev, fontFamily: f.id }))}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    docItem.fontFamily === f.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Anti-AI Guard Burstiness Slider (REQ-12) */}
          <div className="flex items-center gap-2.5 border-l border-slate-200 pl-4">
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <label
              htmlFor="burstiness-slider"
              className="text-xs font-medium text-slate-700 whitespace-nowrap"
            >
              Anti-AI Variation:
            </label>
            <input
              id="burstiness-slider"
              type="range"
              min={0}
              max={100}
              value={docItem.burstinessLevel}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, burstinessLevel: Number(e.target.value) }))
              }
              className="w-24 accent-blue-700 cursor-pointer"
            />
            <span className="font-academic-mono text-xs text-slate-700 tabular-nums w-9">
              {docItem.burstinessLevel}%
            </span>
          </div>
        </div>

        {/* Multi-Format Export Suite (FR-6.1 & FR-6.2) */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleExport('md')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Markdown
          </button>
          <button
            type="button"
            onClick={() => handleExport('latex')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {!canExportClean ? <Lock className="w-3.5 h-3.5 text-amber-600" /> : <FileCode2 className="w-3.5 h-3.5" />}
            LaTeX (.tex)
          </button>
          <button
            type="button"
            onClick={() => handleExport('docx')}
            disabled={exportingDocx}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            {exportingDocx ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : !canExportClean ? (
              <Lock className="w-3.5 h-3.5 text-amber-600" />
            ) : (
              <FileText className="w-3.5 h-3.5" />
            )}
            DOCX
          </button>
          <button
            type="button"
            onClick={() => handleExport('pdf')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {!canExportClean ? <Lock className="w-3.5 h-3.5" /> : <Printer className="w-3.5 h-3.5" />}
            {canExportClean ? 'Export A4 PDF' : 'Unlock Clean PDF'}
          </button>
        </div>
      </div>

      {editorError && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-xs px-4 py-2.5 rounded-lg flex items-center justify-between no-print">
          <span>{editorError}</span>
          <button
            type="button"
            onClick={() => setEditorError(null)}
            className="font-medium underline ml-4"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Side-by-Side Split Screen: Left Rich Editor, Right Live A4 Preview (FR-5.1) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start no-print">
        {/* LEFT PANE: Rich-Text Editing Canvas */}
        <div className="xl:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          {/* Tone & Style Rewriter + Formatting Toolbar (FR-5.2 & FR-5.4) */}
          <div className="border-b border-slate-200 bg-slate-50/80 px-3.5 py-2.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => insertFormatting('**bold text**')}
                  title="Bold"
                  className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-white rounded"
                >
                  <Bold className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => insertFormatting('*italic text*')}
                  title="Italic"
                  className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-white rounded"
                >
                  <Italic className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => insertFormatting('\n- List item\n')}
                  title="Bullet list"
                  className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-white rounded"
                >
                  <List className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => insertFormatting('\n$$\nE = mc^2\n$$\n')}
                  title="Insert KaTeX equation"
                  className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-white rounded"
                >
                  <Sigma className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    insertFormatting(
                      '\n| Parameter | Expected | Measured |\n| :--- | :--- | :--- |\n| Trial 1 | 5.0 V | 4.98 V |\n'
                    )
                  }
                  title="Insert observation table"
                  className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-white rounded"
                >
                  <TableIcon className="w-3.5 h-3.5" />
                </button>
              </div>

              <span className="text-[11px] text-slate-500">
                Highlight text or rewrite active section
              </span>
            </div>

            {/* AI Tone & Style Rewriter Actions (FR-5.4) */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'formal', label: 'Make More Formal' },
                  { id: 'expand', label: 'Expand Content' },
                  { id: 'rephrase', label: 'Rephrase Sentence' },
                  { id: 'anti_plagiarism', label: 'Anti-Plagiarism Adjuster' },
                ] as { id: RewriteAction; label: string }[]
              ).map((act) => (
                <button
                  key={act.id}
                  type="button"
                  disabled={rewritingAction !== null}
                  onClick={() => handleRewrite(act.id)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-blue-600 hover:text-blue-700 rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  {rewritingAction === act.id && (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  )}
                  {act.label}
                </button>
              ))}
            </div>
          </div>

          {/* Section Editors */}
          <div className="divide-y divide-slate-200 max-h-[820px] overflow-y-auto">
            {docItem.sections.map((sec, idx) => {
              const isSelected = activeSection?.id === sec.id;
              return (
                <div
                  key={sec.id}
                  onClick={() => setActiveSectionId(sec.id)}
                  className={`p-4 transition-colors ${
                    isSelected ? 'bg-blue-50/25' : 'bg-white'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span className="font-academic-mono text-xs text-slate-400 tabular-nums">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>
                      <input
                        type="text"
                        value={sec.title}
                        onChange={(e) => {
                          const val = e.target.value;
                          onChange((prev) => ({
                            ...prev,
                            sections: prev.sections.map((item) =>
                              item.id === sec.id ? { ...item, title: val } : item
                            ),
                          }));
                        }}
                        className="text-sm font-semibold text-slate-900 bg-transparent border-b border-transparent focus:border-blue-600 focus:outline-none min-w-0 flex-1"
                      />
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleDraftSection(sec.id)}
                        disabled={loadingSectionId === sec.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors whitespace-nowrap"
                      >
                        {loadingSectionId === sec.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Wand2 className="w-3 h-3" />
                        )}
                        AI Draft
                      </button>
                      <button
                        type="button"
                        onClick={() => handleFetchVisual(sec.id, false)}
                        disabled={mediaLoadingId === sec.id}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap"
                        title="Fetch Wikimedia photo or diagram"
                      >
                        {mediaLoadingId === sec.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <ImageIcon className="w-3 h-3" />
                        )}
                        Auto Figure
                      </button>
                      <button
                        type="button"
                        onClick={() => handleFetchVisual(sec.id, true)}
                        disabled={mediaLoadingId === sec.id}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap"
                        title="Generate vector schematic diagram"
                      >
                        <RefreshCw className="w-3 h-3" />
                        Diagram
                      </button>
                    </div>
                  </div>

                  <textarea
                    ref={(el) => {
                      textareaRefs.current[sec.id] = el;
                    }}
                    rows={6}
                    value={sec.content}
                    onFocus={() => setActiveSectionId(sec.id)}
                    onChange={(e) => {
                      const val = e.target.value;
                      onChange((prev) => ({
                        ...prev,
                        sections: prev.sections.map((item) =>
                          item.id === sec.id ? { ...item, content: val } : item
                        ),
                      }));
                    }}
                    placeholder={`Write or AI-draft content for ${sec.title}. Supports Markdown tables and LaTeX math ($...$ or $$...$$).`}
                    className="w-full p-3 text-sm leading-relaxed text-slate-800 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/15 focus:border-blue-600 resize-y"
                  />

                  {/* Visual Figure & Drag-and-Drop Custom Upload Slot (FR-5.3) */}
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const file = e.dataTransfer.files?.[0];
                      if (file) handleFileUpload(sec.id, file);
                    }}
                    className="mt-2.5 border border-dashed border-slate-200 rounded-lg p-3 bg-slate-50/60"
                  >
                    {sec.imageUrl ? (
                      <div className="flex items-start gap-3">
                        <img
                          src={sec.imageUrl}
                          alt={sec.imageCaption || sec.title}
                          referrerPolicy="no-referrer"
                          className="w-28 h-20 object-contain bg-white border border-slate-200 rounded p-1 shrink-0"
                        />
                        <div className="flex-1 min-w-0 space-y-1.5">
                          <input
                            type="text"
                            value={sec.imageCaption || ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              onChange((prev) => ({
                                ...prev,
                                sections: prev.sections.map((item) =>
                                  item.id === sec.id ? { ...item, imageCaption: val } : item
                                ),
                              }));
                            }}
                            placeholder="Figure caption..."
                            className="w-full text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded px-2 py-1"
                          />
                          <div className="flex items-center justify-between text-[11px] text-slate-500">
                            <span className="truncate">{sec.imageAttribution || 'Embedded Figure'}</span>
                            <div className="flex items-center gap-2 shrink-0">
                              <label className="cursor-pointer text-blue-700 hover:underline font-medium">
                                Replace
                                <input
                                  type="file"
                                  accept=".jpg,.jpeg,.png,.svg,image/*"
                                  className="hidden"
                                  onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    if (f) handleFileUpload(sec.id, f);
                                  }}
                                />
                              </label>
                              <button
                                type="button"
                                onClick={() =>
                                  onChange((prev) => ({
                                    ...prev,
                                    sections: prev.sections.map((item) =>
                                      item.id === sec.id
                                        ? {
                                            ...item,
                                            imageUrl: '',
                                            imageCaption: '',
                                            imageAttribution: '',
                                          }
                                        : item
                                    ),
                                  }))
                                }
                                className="text-red-600 hover:underline inline-flex items-center gap-0.5"
                              >
                                <Trash2 className="w-3 h-3" />
                                Remove
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span>Drag & drop a custom figure (.jpg, .png, .svg) or use Auto Figure above</span>
                        <label className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-slate-200 rounded-md text-slate-700 font-medium cursor-pointer hover:bg-slate-100 whitespace-nowrap shrink-0">
                          <Upload className="w-3 h-3" />
                          Upload Image
                          <input
                            type="file"
                            accept=".jpg,.jpeg,.png,.svg,image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handleFileUpload(sec.id, f);
                            }}
                          />
                        </label>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Academic Citation & Bibliography Generator (FR-4.4) */}
            <div className="p-4 bg-white space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-slate-700" />
                  <h4 className="text-sm font-semibold text-slate-900">
                    Academic Citations & Bibliography
                  </h4>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
                    {(['IEEE', 'APA', 'MLA'] as CitationStyle[]).map((style) => (
                      <button
                        key={style}
                        type="button"
                        onClick={() =>
                          onChange((prev) => ({ ...prev, citationStyle: style }))
                        }
                        className={`px-2 py-1 text-xs font-medium rounded transition-colors ${
                          docItem.citationStyle === style
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {style}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={handleGenerateCitations}
                    disabled={citationsLoading}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap disabled:opacity-50"
                  >
                    {citationsLoading && <Loader2 className="w-3 h-3 animate-spin" />}
                    Generate {docItem.citationStyle} References
                  </button>
                </div>
              </div>

              <textarea
                rows={4}
                value={docItem.references.join('\n')}
                onChange={(e) => {
                  const lines = e.target.value
                    .split('\n')
                    .map((l) => l.trim())
                    .filter(Boolean);
                  onChange((prev) => ({ ...prev, references: lines }));
                }}
                placeholder="One formatted citation per line..."
                className="w-full p-2.5 text-xs leading-relaxed border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>
        </div>

        {/* RIGHT PANE: Live A4 Page Preview (FR-5.1) */}
        <div className="xl:col-span-6 bg-slate-200/75 border border-slate-300 rounded-xl overflow-hidden flex flex-col">
          <div className="bg-white border-b border-slate-200 px-4 py-2.5 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 text-slate-600">
              <span className="font-semibold text-slate-900">Live A4 Preview</span>
              <span aria-hidden="true">·</span>
              <span className="font-academic-mono tabular-nums">210 × 297 mm</span>
              <span aria-hidden="true">·</span>
              <span className={canExportClean ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                {canExportClean ? 'Export Unlocked' : 'Preview Watermarked'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-slate-500">Zoom:</span>
              <select
                value={zoomScale}
                onChange={(e) => setZoomScale(Number(e.target.value))}
                className="bg-slate-100 border border-slate-200 rounded px-2 py-1 text-xs font-academic-mono"
              >
                <option value={0.55}>55%</option>
                <option value={0.65}>65%</option>
                <option value={0.72}>72%</option>
                <option value={0.85}>85%</option>
                <option value={1}>100%</option>
              </select>
            </div>
          </div>

          <div className="overflow-auto p-6 max-h-[820px] flex flex-col items-center gap-6">
            {/* Scaled Cover Page */}
            <div
              style={{
                width: `${794 * zoomScale}px`,
                height: `${1123 * zoomScale}px`,
              }}
              className="shrink-0 relative"
            >
              <div
                style={{
                  transform: `scale(${zoomScale})`,
                  transformOrigin: 'top left',
                }}
              >
                <CoverPagePreview
                  metadata={docItem.metadata}
                  theme={docItem.coverTheme}
                  category={docItem.category}
                  unlockedExport={canExportClean}
                />
              </div>
            </div>

            {/* Scaled Body Content Sheet */}
            <div
              style={{
                width: `${794 * zoomScale}px`,
                minHeight: `${1123 * zoomScale}px`,
              }}
              className="shrink-0 relative"
            >
              <div
                style={{
                  transform: `scale(${zoomScale})`,
                  transformOrigin: 'top left',
                }}
              >
                <div className={`a4-sheet p-14 relative ${fontClass}`}>
                  {!canExportClean && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 flex items-center justify-center z-20"
                    >
                      <div className="-rotate-35 text-slate-900/[0.05] font-bold text-5xl tracking-widest uppercase whitespace-nowrap">
                        AcademiCraft Preview
                      </div>
                    </div>
                  )}

                  {/* Running Header */}
                  <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-8 text-[11px] text-slate-500 font-academic-sans">
                    <span className="truncate max-w-[460px]">
                      {docItem.metadata.courseCode} — {docItem.metadata.title}
                    </span>
                    <span className="font-academic-mono shrink-0">
                      {docItem.metadata.studentId}
                    </span>
                  </div>

                  <div className="space-y-7 relative z-10">
                    {docItem.sections.map((sec, idx) => (
                      <section key={sec.id} className="a4-section-block">
                        <h2 className="a4-section-heading text-lg font-bold text-slate-900 border-b border-slate-200 pb-1.5 mb-3">
                          {idx + 1}. {sec.title}
                        </h2>
                        <RichAcademicRenderer content={sec.content} />
                        {sec.imageUrl && (
                          <figure className="my-5 flex flex-col items-center">
                            <img
                              src={sec.imageUrl}
                              alt={sec.imageCaption || sec.title}
                              referrerPolicy="no-referrer"
                              className="max-h-64 max-w-full object-contain border border-slate-200 rounded bg-white p-2"
                            />
                            <figcaption className="text-xs text-slate-600 mt-2 text-center italic">
                              Figure {idx + 1}: {sec.imageCaption || sec.title}
                            </figcaption>
                          </figure>
                        )}
                      </section>
                    ))}

                    {docItem.references.length > 0 && (
                      <section className="a4-section-block pt-4 border-t border-slate-200">
                        <h2 className="a4-section-heading text-lg font-bold text-slate-900 mb-3">
                          References ({docItem.citationStyle})
                        </h2>
                        <ol className="space-y-2 text-[12.5px] leading-relaxed text-slate-800">
                          {docItem.references.map((ref, rIdx) => (
                            <li key={rIdx}>{ref}</li>
                          ))}
                        </ol>
                      </section>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Dedicated Hidden-On-Screen Print-Ready A4 Document (NFR-2) */}
      <div className="hidden print-only-root">
        <CoverPagePreview
          metadata={docItem.metadata}
          theme={docItem.coverTheme}
          category={docItem.category}
          unlockedExport={canExportClean}
        />
        <div className={`a4-print-page ${fontClass}`}>
          <div className="flex items-center justify-between border-b border-slate-200 pb-2 mb-6 text-[10.5px] text-slate-500 font-academic-sans">
            <span>
              {docItem.metadata.courseCode} — {docItem.metadata.title}
            </span>
            <span className="font-academic-mono">{docItem.metadata.studentId}</span>
          </div>
          <div className="space-y-6">
            {docItem.sections.map((sec, idx) => (
              <section key={sec.id} className="a4-section-block">
                <h2 className="a4-section-heading text-lg font-bold text-slate-900 border-b border-slate-200 pb-1 mb-2.5">
                  {idx + 1}. {sec.title}
                </h2>
                <RichAcademicRenderer content={sec.content} />
                {sec.imageUrl && (
                  <figure className="my-4 flex flex-col items-center">
                    <img
                      src={sec.imageUrl}
                      alt={sec.imageCaption || sec.title}
                      referrerPolicy="no-referrer"
                      className="max-h-60 max-w-full object-contain border border-slate-200 rounded bg-white p-1.5"
                    />
                    <figcaption className="text-xs text-slate-600 mt-1.5 text-center italic">
                      Figure {idx + 1}: {sec.imageCaption || sec.title}
                    </figcaption>
                  </figure>
                )}
              </section>
            ))}

            {docItem.references.length > 0 && (
              <section className="a4-section-block pt-4 border-t border-slate-200">
                <h2 className="a4-section-heading text-lg font-bold text-slate-900 mb-2.5">
                  References ({docItem.citationStyle})
                </h2>
                <ol className="space-y-1.5 text-[12px] leading-relaxed text-slate-800">
                  {docItem.references.map((ref, rIdx) => (
                    <li key={rIdx}>{ref}</li>
                  ))}
                </ol>
              </section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
