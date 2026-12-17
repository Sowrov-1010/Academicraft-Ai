import React from 'react';
import { AcademicMetadata, CoverTheme, TaskCategory } from '../types';

interface Props {
  metadata: AcademicMetadata;
  theme: CoverTheme;
  category: TaskCategory;
  unlockedExport: boolean;
}

export const CoverPagePreview: React.FC<Props> = ({
  metadata,
  theme,
  category,
  unlockedExport,
}) => {
  const docLabel = category === 'lab_report' ? 'Laboratory Report' : 'Academic Assignment';

  return (
    <div className="a4-sheet a4-print-page p-14 flex flex-col justify-between overflow-hidden select-none">
      {/* Free Preview Watermark when gated (FR-6.2) */}
      {!unlockedExport && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center z-20"
        >
          <div className="-rotate-35 text-slate-900/[0.06] font-bold text-5xl tracking-widest uppercase whitespace-nowrap">
            AcademiCraft Preview
          </div>
        </div>
      )}

      {/* Theme-specific vector accents (FR-2.2) */}
      {theme === 'tech_cs' && (
        <div className="relative z-10 flex flex-col flex-1 justify-between font-academic-sans">
          <div>
            {/* Circuit Board Vector Accent Header */}
            <div className="flex items-center justify-between border-b-2 border-slate-900 pb-5">
              <div>
                <p className="font-academic-mono text-xs uppercase tracking-widest text-blue-700 font-medium">
                  {metadata.courseCode || 'COURSE CODE'} · {docLabel}
                </p>
                <h2 className="text-lg font-bold text-slate-900 mt-1">
                  {metadata.institution || 'University Name'}
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Department of {metadata.department || 'Engineering'}
                </p>
              </div>
              <svg
                width="96"
                height="56"
                viewBox="0 0 96 56"
                fill="none"
                aria-hidden="true"
                className="shrink-0 text-slate-800"
              >
                <path
                  d="M4 14H28L38 24H68M4 42H22L32 32H74M52 8V24M64 32V48"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                />
                <circle cx="72" cy="24" r="4" stroke="#1D4ED8" strokeWidth="2" />
                <circle cx="78" cy="32" r="4" stroke="#1D4ED8" strokeWidth="2" />
                <rect x="48" y="4" width="8" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
                <rect x="60" y="44" width="8" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
              </svg>
            </div>

            <div className="mt-16">
              <p className="font-academic-mono text-xs text-slate-500">
                {metadata.courseName || 'Course Title'}
              </p>
              {metadata.experimentNo && (
                <p className="font-academic-mono text-sm font-semibold text-blue-700 mt-3">
                  {metadata.experimentNo}
                </p>
              )}
              <h1 className="text-3xl font-bold text-slate-900 leading-tight mt-4 text-balance">
                {metadata.title || 'Assignment / Lab Report Title'}
              </h1>
              <div className="w-20 h-1 bg-blue-700 mt-6" />
            </div>
          </div>

          <div className="border border-slate-300 bg-slate-50/70 p-6 grid grid-cols-2 gap-6 text-xs">
            <div>
              <p className="font-academic-mono text-[11px] uppercase tracking-wider text-slate-500">
                Submitted To
              </p>
              <p className="text-sm font-semibold text-slate-900 mt-1.5">
                {metadata.instructorName || 'Instructor Name'}
              </p>
              <p className="text-slate-600 mt-0.5">
                {metadata.instructorDesignation || 'Faculty Designation'}
              </p>
            </div>
            <div>
              <p className="font-academic-mono text-[11px] uppercase tracking-wider text-slate-500">
                Submitted By
              </p>
              <p className="text-sm font-semibold text-slate-900 mt-1.5">
                {metadata.studentName || 'Student Name'}
              </p>
              <p className="font-academic-mono text-slate-700 mt-0.5">
                ID: {metadata.studentId || '—'} · {metadata.sectionBatch || '—'}
              </p>
              <p className="text-slate-500 mt-2">
                Submission Date: <span className="font-academic-mono text-slate-800">{metadata.submissionDate}</span>
              </p>
            </div>
          </div>
        </div>
      )}

      {theme === 'natural_sciences' && (
        <div className="relative z-10 flex flex-col flex-1 justify-between font-academic-sans">
          <div>
            {/* Molecular / Microscopic Geometric Header */}
            <div className="flex items-start justify-between pb-6 border-b border-slate-300">
              <div className="space-y-1">
                <p className="text-xs font-semibold tracking-wider uppercase text-teal-800">
                  {docLabel} · {metadata.courseCode || 'SCI-101'}
                </p>
                <h2 className="text-xl font-bold text-slate-900">
                  {metadata.institution || 'University Name'}
                </h2>
                <p className="text-xs text-slate-600">
                  Faculty of Natural Sciences · Dept. of {metadata.department || 'Chemistry'}
                </p>
              </div>
              <svg width="88" height="72" viewBox="0 0 88 72" fill="none" aria-hidden="true">
                <polygon
                  points="32,8 48,17 48,35 32,44 16,35 16,17"
                  stroke="#0F766E"
                  strokeWidth="1.75"
                />
                <polygon
                  points="64,26 80,35 80,53 64,62 48,53 48,35"
                  stroke="#0F172A"
                  strokeWidth="1.5"
                />
                <circle cx="32" cy="26" r="4" fill="#0F766E" />
                <circle cx="64" cy="44" r="3.5" fill="#0F172A" />
              </svg>
            </div>

            <div className="mt-20 text-center px-6">
              <p className="text-sm font-medium text-slate-600">
                {metadata.courseName || 'Course Name'}
              </p>
              {metadata.experimentNo && (
                <p className="text-sm font-semibold text-teal-800 mt-3">
                  {metadata.experimentNo}
                </p>
              )}
              <h1 className="text-3xl font-bold text-slate-900 leading-snug mt-4 text-balance">
                {metadata.title || 'Laboratory Report Title'}
              </h1>
            </div>
          </div>

          <div className="border-t border-b border-slate-300 py-6 grid grid-cols-2 gap-8 text-xs">
            <div className="space-y-1.5">
              <p className="font-semibold text-slate-500 uppercase tracking-wider text-[11px]">
                Supervisor / Instructor
              </p>
              <p className="text-sm font-semibold text-slate-900">{metadata.instructorName}</p>
              <p className="text-slate-600">{metadata.instructorDesignation}</p>
            </div>
            <div className="space-y-1.5">
              <p className="font-semibold text-slate-500 uppercase tracking-wider text-[11px]">
                Researcher / Student
              </p>
              <p className="text-sm font-semibold text-slate-900">{metadata.studentName}</p>
              <p className="text-slate-700">
                Roll/ID: {metadata.studentId} · {metadata.sectionBatch}
              </p>
              <p className="text-slate-600">Submitted: {metadata.submissionDate}</p>
            </div>
          </div>
        </div>
      )}

      {theme === 'business_corp' && (
        <div className="relative z-10 flex flex-col flex-1 justify-between border-2 border-slate-900 p-2 font-academic-sans">
          <div className="border border-slate-400 p-10 flex flex-col flex-1 justify-between">
            <div>
              <div className="flex items-center justify-between text-xs text-slate-600 border-b border-slate-300 pb-4">
                <span className="font-semibold uppercase tracking-widest text-slate-900">
                  {metadata.institution}
                </span>
                <span className="font-academic-mono">{metadata.courseCode}</span>
              </div>

              <div className="mt-20">
                <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">
                  {docLabel} · {metadata.courseName}
                </p>
                <h1 className="text-3xl font-bold text-slate-900 leading-tight mt-4 text-balance">
                  {metadata.title}
                </h1>
                {metadata.experimentNo && (
                  <p className="text-sm font-medium text-slate-600 mt-3">{metadata.experimentNo}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-6 pt-6 border-t border-slate-300 text-xs">
              <div>
                <p className="text-slate-500 uppercase tracking-wider text-[11px]">Prepared For</p>
                <p className="text-sm font-semibold text-slate-900 mt-1">{metadata.instructorName}</p>
                <p className="text-slate-600">{metadata.instructorDesignation}</p>
              </div>
              <div>
                <p className="text-slate-500 uppercase tracking-wider text-[11px]">Prepared By</p>
                <p className="text-sm font-semibold text-slate-900 mt-1">{metadata.studentName}</p>
                <p className="text-slate-700">
                  ID: {metadata.studentId} · {metadata.department}
                </p>
                <p className="text-slate-500 mt-1">
                  {metadata.sectionBatch} · {metadata.submissionDate}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {theme === 'classic_academic' && (
        <div className="relative z-10 flex flex-col flex-1 justify-between font-academic-serif text-center">
          <div className="pt-4">
            {/* Formal University Crest Emblem */}
            <div className="flex justify-center mb-4">
              <svg width="56" height="56" viewBox="0 0 56 56" fill="none" aria-hidden="true">
                <path
                  d="M28 6L46 13V27C46 38.5 38.2 47.4 28 51C17.8 47.4 10 38.5 10 27V13L28 6Z"
                  stroke="#0F172A"
                  strokeWidth="1.75"
                />
                <path d="M28 13V43M16 24H40" stroke="#1D4ED8" strokeWidth="1.25" />
                <circle cx="28" cy="24" r="4" stroke="#0F172A" strokeWidth="1.5" fill="#FFFFFF" />
              </svg>
            </div>
            <h2 className="text-xl font-bold tracking-wide text-slate-900 uppercase">
              {metadata.institution || 'University Name'}
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Department of {metadata.department || 'Academic Studies'}
            </p>

            <div className="mt-16 border-t border-b border-slate-300 py-8 px-4">
              <p className="text-xs uppercase tracking-widest text-slate-500 font-academic-sans">
                {docLabel} · {metadata.courseCode}
              </p>
              <p className="text-base font-medium text-slate-700 mt-2">
                {metadata.courseName}
              </p>
              <h1 className="text-3xl font-bold text-slate-900 leading-snug mt-5 text-balance">
                {metadata.title}
              </h1>
              {metadata.experimentNo && (
                <p className="text-sm italic text-slate-600 mt-3">{metadata.experimentNo}</p>
              )}
            </div>
          </div>

          <div className="text-left border-t border-slate-300 pt-6 grid grid-cols-2 gap-8 text-xs font-academic-sans">
            <div>
              <p className="uppercase tracking-wider text-slate-500 font-semibold text-[11px]">
                Submitted To
              </p>
              <p className="text-sm font-semibold text-slate-900 mt-1.5">{metadata.instructorName}</p>
              <p className="text-slate-600 mt-0.5">{metadata.instructorDesignation}</p>
            </div>
            <div>
              <p className="uppercase tracking-wider text-slate-500 font-semibold text-[11px]">
                Submitted By
              </p>
              <p className="text-sm font-semibold text-slate-900 mt-1.5">{metadata.studentName}</p>
              <p className="text-slate-700 mt-0.5">
                Roll/ID: {metadata.studentId} · {metadata.sectionBatch}
              </p>
              <p className="text-slate-500 mt-1.5">Date of Submission: {metadata.submissionDate}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
