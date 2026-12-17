import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  GripVertical,
  Loader2,
  Plus,
  Trash2,
  Wand2,
} from 'lucide-react';
import {
  AcademicDocument,
  AcademicMetadata,
  CoverTheme,
  DocumentSection,
  TaskCategory,
} from '../types';
import {
  buildPipelineSections,
  COVER_THEME_META,
  createSectionId,
} from '../lib/defaults';

interface Props {
  document: AcademicDocument;
  onChange: (updater: (prev: AcademicDocument) => AcademicDocument) => void;
  onDraftAllSections: () => Promise<void>;
  isDraftingAll: boolean;
  onTokensUsed: (tokens: number) => void;
}

export const SectionBuilder: React.FC<Props> = ({
  document: docItem,
  onChange,
  onDraftAllSections,
  isDraftingAll,
  onTokensUsed,
}) => {
  const [topicPrompt, setTopicPrompt] = useState('');
  const [inferring, setInferring] = useState(false);
  const [inferError, setInferError] = useState<string | null>(null);
  const [newSectionTitle, setNewSectionTitle] = useState('');
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const updateMeta = (field: keyof AcademicMetadata, value: string) => {
    onChange((prev) => ({
      ...prev,
      metadata: { ...prev.metadata, [field]: value },
    }));
  };

  const handleCategorySwitch = (category: TaskCategory) => {
    onChange((prev) => ({
      ...prev,
      category,
      coverTheme:
        category === 'lab_report' && prev.coverTheme === 'classic_academic'
          ? 'tech_cs'
          : prev.coverTheme,
      metadata: {
        ...prev.metadata,
        experimentNo:
          category === 'lab_report'
            ? prev.metadata.experimentNo || 'Experiment No. 01'
            : '',
      },
      sections: buildPipelineSections(category),
    }));
  };

  const handleAutoInfer = async () => {
    const query = topicPrompt.trim() || docItem.metadata.title;
    if (!query) return;
    setInferring(true);
    setInferError(null);
    try {
      const res = await fetch('/api/ai/infer-metadata', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: query, category: docItem.category }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Metadata inference failed');
      const d = json.data;
      onTokensUsed(Number(json.tokensEstimated || 200));

      onChange((prev) => ({
        ...prev,
        coverTheme: (d.coverTheme as CoverTheme) || prev.coverTheme,
        metadata: {
          ...prev.metadata,
          title: d.title || prev.metadata.title,
          courseName: d.courseName || prev.metadata.courseName,
          courseCode: d.courseCode || prev.metadata.courseCode,
          experimentNo:
            prev.category === 'lab_report'
              ? d.experimentNo || prev.metadata.experimentNo || 'Experiment No. 01'
              : '',
          department: d.department || prev.metadata.department,
        },
        sections:
          Array.isArray(d.suggestedSections) && d.suggestedSections.length > 0
            ? buildPipelineSections(prev.category, d.suggestedSections)
            : prev.sections,
      }));
    } catch (err) {
      setInferError(err instanceof Error ? err.message : 'Unable to infer metadata.');
    } finally {
      setInferring(false);
    }
  };

  const handleAddSection = () => {
    const clean = newSectionTitle.trim();
    if (!clean) return;
    onChange((prev) => ({
      ...prev,
      sections: [
        ...prev.sections,
        {
          id: createSectionId(),
          title: clean,
          content: '',
          order: prev.sections.length,
        },
      ],
    }));
    setNewSectionTitle('');
  };

  const handleDeleteSection = (id: string) => {
    onChange((prev) => ({
      ...prev,
      sections: prev.sections
        .filter((s) => s.id !== id)
        .map((s, idx) => ({ ...s, order: idx })),
    }));
  };

  const moveSection = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= docItem.sections.length || fromIdx === toIdx) return;
    onChange((prev) => {
      const copy: DocumentSection[] = [...prev.sections];
      const [moved] = copy.splice(fromIdx, 1);
      copy.splice(toIdx, 0, moved);
      return {
        ...prev,
        sections: copy.map((s, idx) => ({ ...s, order: idx })),
      };
    });
  };

  return (
    <div className="space-y-6">
      {/* Category Toggle & AI Auto-Infer */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Document Pipeline & Metadata Engine
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Select assignment or lab report mode, auto-populate academic fields, and tailor the cover page theme.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => handleCategorySwitch('assignment')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                docItem.category === 'assignment'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Assignment Mode
            </button>
            <button
              type="button"
              onClick={() => handleCategorySwitch('lab_report')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                docItem.category === 'lab_report'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Lab Report Mode
            </button>
          </div>
        </div>

        {/* AI Topic Auto-Population */}
        <div className="space-y-2">
          <label className="block text-xs font-medium text-slate-700">
            Topic or Prompt for AI Metadata & Section Detection
          </label>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={topicPrompt}
              onChange={(e) => setTopicPrompt(e.target.value)}
              placeholder="e.g., RC Low-Pass Filter Frequency Response Analysis for Analog Electronics Lab"
              className="flex-1 px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
            <button
              type="button"
              onClick={handleAutoInfer}
              disabled={inferring}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {inferring ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
              Auto-Infer Fields
            </button>
          </div>
          {inferError && <p className="text-xs text-red-600">{inferError}</p>}
        </div>

        {/* Mandatory Academic Fields (FR-2.1) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Document / Experiment Title
            </label>
            <input
              type="text"
              value={docItem.metadata.title}
              onChange={(e) => updateMeta('title', e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Experiment No. {docItem.category === 'assignment' && '(Optional)'}
            </label>
            <input
              type="text"
              value={docItem.metadata.experimentNo}
              onChange={(e) => updateMeta('experimentNo', e.target.value)}
              placeholder="Experiment No. 01"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Institution / University Name
            </label>
            <input
              type="text"
              value={docItem.metadata.institution}
              onChange={(e) => updateMeta('institution', e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Course Name</label>
            <input
              type="text"
              value={docItem.metadata.courseName}
              onChange={(e) => updateMeta('courseName', e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Course Code</label>
            <input
              type="text"
              value={docItem.metadata.courseCode}
              onChange={(e) => updateMeta('courseCode', e.target.value)}
              className="w-full px-3 py-2 text-sm font-academic-mono border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Instructor Name</label>
            <input
              type="text"
              value={docItem.metadata.instructorName}
              onChange={(e) => updateMeta('instructorName', e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Instructor Designation
            </label>
            <input
              type="text"
              value={docItem.metadata.instructorDesignation}
              onChange={(e) => updateMeta('instructorDesignation', e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Department</label>
            <input
              type="text"
              value={docItem.metadata.department}
              onChange={(e) => updateMeta('department', e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Student Name</label>
            <input
              type="text"
              value={docItem.metadata.studentName}
              onChange={(e) => updateMeta('studentName', e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Student ID / Roll</label>
            <input
              type="text"
              value={docItem.metadata.studentId}
              onChange={(e) => updateMeta('studentId', e.target.value)}
              className="w-full px-3 py-2 text-sm font-academic-mono border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Section / Batch</label>
              <input
                type="text"
                value={docItem.metadata.sectionBatch}
                onChange={(e) => updateMeta('sectionBatch', e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Submission Date</label>
              <input
                type="date"
                value={docItem.metadata.submissionDate}
                onChange={(e) => updateMeta('submissionDate', e.target.value)}
                className="w-full px-2.5 py-2 text-sm font-academic-mono border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Discipline Cover Page Themes (FR-2.2) */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Cover Page Visual Theme</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Discipline-tailored cover layout updated live in the A4 canvas.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {(Object.keys(COVER_THEME_META) as CoverTheme[]).map((themeKey) => {
            const meta = COVER_THEME_META[themeKey];
            const active = docItem.coverTheme === themeKey;
            return (
              <button
                key={themeKey}
                type="button"
                onClick={() => onChange((prev) => ({ ...prev, coverTheme: themeKey }))}
                className={`text-left p-3.5 rounded-lg border transition-colors ${
                  active
                    ? 'border-blue-700 bg-blue-50/50'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <p className="text-xs text-slate-500">{meta.discipline}</p>
                <p className="text-sm font-semibold text-slate-900 mt-1">{meta.label}</p>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{meta.description}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Dynamic Section Manager (FR-3.3) */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Section Pipeline ({docItem.sections.length} active sections)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Drag rows to reorder, add custom sections, or generate all sections via Gemini AI.
            </p>
          </div>
          <button
            type="button"
            onClick={onDraftAllSections}
            disabled={isDraftingAll || docItem.sections.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            {isDraftingAll ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Wand2 className="w-3.5 h-3.5" />
            )}
            {isDraftingAll ? 'Drafting Full Report...' : 'Draft All Sections with AI'}
          </button>
        </div>

        <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden">
          {docItem.sections.map((sec, idx) => {
            const wordCount = sec.content.trim() ? sec.content.trim().split(/\s+/).length : 0;
            return (
              <div
                key={sec.id}
                draggable
                onDragStart={() => setDragIndex(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIndex !== null) moveSection(dragIndex, idx);
                  setDragIndex(null);
                }}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-white hover:bg-slate-50 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <GripVertical className="w-4 h-4 text-slate-400 cursor-grab shrink-0" />
                  <span className="font-academic-mono text-xs text-slate-400 w-6 shrink-0 tabular-nums">
                    {String(idx + 1).padStart(2, '0')}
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
                    className="text-sm font-medium text-slate-900 bg-transparent border-b border-transparent focus:border-blue-600 focus:outline-none min-w-0 flex-1 py-0.5"
                  />
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-academic-mono text-xs text-slate-500 tabular-nums hidden sm:inline">
                    {wordCount} words
                  </span>
                  <button
                    type="button"
                    onClick={() => moveSection(idx, idx - 1)}
                    disabled={idx === 0}
                    aria-label="Move section up"
                    className="p-1.5 text-slate-500 hover:text-slate-900 disabled:opacity-30"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveSection(idx, idx + 1)}
                    disabled={idx === docItem.sections.length - 1}
                    aria-label="Move section down"
                    className="p-1.5 text-slate-500 hover:text-slate-900 disabled:opacity-30"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteSection(sec.id)}
                    aria-label="Delete section"
                    className="p-1.5 text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Add Custom Section */}
        <div className="flex gap-2.5 pt-1">
          <input
            type="text"
            value={newSectionTitle}
            onChange={(e) => setNewSectionTitle(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAddSection()}
            placeholder="Add custom section (e.g., Troubleshooting Code, Safety Precautions)"
            className="flex-1 px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
          />
          <button
            type="button"
            onClick={handleAddSection}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Section
          </button>
        </div>
      </div>
    </div>
  );
};
