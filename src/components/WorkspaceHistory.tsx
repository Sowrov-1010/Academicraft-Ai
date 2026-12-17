import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FilePlus2,
  FolderOpen,
  Search,
  Trash2,
} from 'lucide-react';
import { AcademicDocument, DocumentStatus } from '../types';

interface Props {
  documents: AcademicDocument[];
  activeDocumentId: string;
  onSelectDocument: (doc: AcademicDocument) => void;
  onCreateNew: (category: 'assignment' | 'lab_report') => void;
  onDeleteDocument: (docId: string) => void;
  onToggleStatus: (doc: AcademicDocument) => void;
}

export const WorkspaceHistory: React.FC<Props> = ({
  documents,
  activeDocumentId,
  onSelectDocument,
  onCreateNew,
  onDeleteDocument,
  onToggleStatus,
}) => {
  const [filterStatus, setFilterStatus] = useState<'all' | DocumentStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const filtered = documents.filter((d) => {
    const matchesStatus = filterStatus === 'all' || d.status === filterStatus;
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      d.metadata.title.toLowerCase().includes(q) ||
      d.metadata.courseCode.toLowerCase().includes(q) ||
      d.metadata.courseName.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Academic Project History
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Resume in-progress drafts, mark completed submissions, or start a new document pipeline.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onCreateNew('assignment')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            New Assignment
          </button>
          <button
            type="button"
            onClick={() => onCreateNew('lab_report')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            New Lab Report
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {(
            [
              { id: 'all', label: `All (${documents.length})` },
              {
                id: 'in_progress',
                label: `In-Progress (${documents.filter((d) => d.status === 'in_progress').length})`,
              },
              {
                id: 'completed',
                label: `Completed (${documents.filter((d) => d.status === 'completed').length})`,
              },
            ] as { id: 'all' | DocumentStatus; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterStatus(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                filterStatus === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by title or course code..."
            className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
          <p className="text-sm font-medium text-slate-800">No matching documents found</p>
          <p className="text-xs text-slate-500">
            Create a new assignment or lab report above to start drafting.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-200">
          {filtered.map((docItem) => {
            const isActive = docItem.id === activeDocumentId;
            return (
              <div
                key={docItem.id}
                className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/80 transition-colors ${
                  isActive ? 'bg-blue-50/30' : ''
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-academic-mono font-medium text-slate-700">
                      {docItem.metadata.courseCode || 'COURSE'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {docItem.category === 'lab_report' ? 'Lab Report' : 'Assignment'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{docItem.wordCount} words</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`inline-flex items-center gap-1 font-medium ${
                        docItem.status === 'completed' ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {docItem.status === 'completed' ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : (
                        <Clock className="w-3 h-3" />
                      )}
                      {docItem.status === 'completed' ? 'Completed' : 'In Progress'}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 truncate">
                    {docItem.metadata.title || 'Untitled Document'}
                  </h3>
                  <p className="text-xs text-slate-500 truncate">
                    {docItem.metadata.institution} · Updated{' '}
                    {docItem.updatedAtIso
                      ? new Date(docItem.updatedAtIso).toLocaleDateString()
                      : 'Recently'}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleStatus(docItem)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-lg transition-colors whitespace-nowrap"
                  >
                    {docItem.status === 'completed' ? 'Reopen Draft' : 'Mark Completed'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectDocument(docItem)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    {isActive ? 'Editing' : 'Open in Studio'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteDocument(docItem.id)}
                    aria-label="Delete document"
                    className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
