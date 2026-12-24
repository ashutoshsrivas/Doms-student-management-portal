'use client';

// One project in full — description, expected output, skills — with its
// files. The project's board, the faculty who proposed it, and staff can
// add files. Never shows who proposed the project.

import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { FiDownload, FiFile, FiLoader, FiPaperclip, FiTrash2, FiUpload, FiX } from 'react-icons/fi';
import apiClient from '@/app/lib/apiClient';
import { SharedFile, errorOf, fileSize, fmtDateTime, FILE_ACCEPT } from './types';

type Detail = {
  project: {
    id: string; code: string | null; title: string; domain: string | null; problem: string | null; expectedOutput: string | null;
    industryPartner: string | null; roles: string | null; skills: string | null; notes: string | null; board: string | null;
    selectionMode: 'TEAM' | 'SELECTION';
  };
  files: SharedFile[];
  canUpload: boolean;
};

export function FileList({ files, onDelete }: { files: SharedFile[]; onDelete?: (f: SharedFile) => void }) {
  if (!files.length) return null;
  return (
    <ul className="space-y-1.5">
      {files.map((f) => (
        <li key={f.id} className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm">
          <FiFile className="h-4 w-4 flex-none text-gray-400" />
          <a href={f.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate font-medium text-blue-700 hover:underline">{f.name}</a>
          <span className="hidden flex-none text-xs text-gray-400 sm:inline">{fileSize(f.size)}{f.uploadedBy ? ` · ${f.uploadedBy}` : ''}</span>
          <a href={f.url} target="_blank" rel="noopener noreferrer" aria-label={`Download ${f.name}`} className="flex-none text-gray-500 hover:text-blue-700"><FiDownload className="h-4 w-4" /></a>
          {onDelete && f.canDelete && (
            <button type="button" aria-label={`Remove ${f.name}`} className="flex-none text-gray-400 hover:text-rose-600" onClick={() => onDelete(f)}><FiTrash2 className="h-4 w-4" /></button>
          )}
        </li>
      ))}
    </ul>
  );
}

// Upload files one after another to an endpoint taking a single "file".
export async function uploadFiles(url: string, list: File[]) {
  let ok = 0;
  for (const file of list) {
    if (file.size > 25 * 1024 * 1024) { toast.error(`${file.name} is over 25 MB`); continue; }
    const form = new FormData();
    form.append('file', file);
    try {
      await apiClient.post(url, form, { headers: { 'Content-Type': 'multipart/form-data' } });
      ok += 1;
    } catch (e) {
      toast.error(`${file.name}: ${errorOf(e, 'upload failed')}`);
    }
  }
  return ok;
}

export default function ProjectDetail({ projectId, onClose }: { projectId: string; onClose: () => void }) {
  const [d, setD] = useState<Detail | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const load = useCallback(() => apiClient.get(`/projects/items/${projectId}/detail`).then(({ data }) => setD(data))
    .catch((e) => { toast.error(errorOf(e, 'Could not open the project')); onClose(); }), [projectId, onClose]);
   
  useEffect(() => { load(); }, [load]);

  const add = async (list: FileList | null) => {
    if (!list?.length) return;
    setBusy(true);
    const n = await uploadFiles(`/projects/items/${projectId}/files`, Array.from(list));
    if (n) toast.success(`${n} file${n === 1 ? '' : 's'} added`);
    if (input.current) input.current.value = '';
    await load();
    setBusy(false);
  };
  const remove = async (f: SharedFile) => {
    if (!window.confirm(`Remove ${f.name} from this project?`)) return;
    try {
      await apiClient.delete(`/projects/files/${f.id}`);
      await load();
    } catch (e) {
      toast.error(errorOf(e, 'Could not remove it'));
    }
  };
  const p = d?.project;
  const section = (title: string, value: string | null) => (value ? (
    <div>
      <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500">{title}</h4>
      <p className="mt-1 whitespace-pre-line text-sm text-gray-800">{value}</p>
    </div>
  ) : null);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={onClose}>
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col rounded-t-2xl bg-white sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 border-b border-gray-100 px-5 py-4">
          <div className="min-w-0">
            {p && (
              <div className="flex flex-wrap items-center gap-2">
                {p.code && <span className="rounded-full bg-gray-900 px-2.5 py-0.5 text-xs font-bold text-white">{p.code}</span>}
                {p.board && <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">Board {p.board}</span>}
                {p.domain && <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-700">{p.domain}</span>}
              </div>
            )}
            <h3 className="mt-2 text-lg font-bold text-gray-900">{p ? p.title : 'Loading…'}</h3>
          </div>
          <button type="button" aria-label="Close" className="flex-none rounded-lg p-1.5 text-gray-500 hover:bg-gray-100" onClick={onClose}><FiX className="h-5 w-5" /></button>
        </div>
        {!d || !p ? <div className="p-10"><FiLoader className="mx-auto h-5 w-5 animate-spin text-gray-400" /></div> : (
          <div className="flex-1 space-y-5 overflow-y-auto p-5">
            {section('Problem / description', p.problem)}
            {section('Expected output', p.expectedOutput)}
            {section('Roles in the team', p.roles)}
            {section('Skills needed', p.skills)}
            {section('Industry partner', p.industryPartner)}
            {section('Notes', p.notes)}
            <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="flex items-center gap-2 text-sm font-bold text-gray-900"><FiPaperclip className="h-4 w-4" /> Files ({d.files.length})</h4>
                {d.canUpload && (
                  <>
                    <input ref={input} type="file" multiple accept={FILE_ACCEPT} className="hidden" onChange={(e) => add(e.target.files)} />
                    <button type="button" disabled={busy} onClick={() => input.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
                      {busy ? <FiLoader className="h-3.5 w-3.5 animate-spin" /> : <FiUpload className="h-3.5 w-3.5" />} Add files
                    </button>
                  </>
                )}
              </div>
              <div className="mt-3">
                {d.files.length ? <FileList files={d.files} onDelete={remove} />
                  : <p className="text-sm text-gray-500">{d.canUpload ? 'No files yet. Add briefs, datasets, templates or reading material (up to 25 MB each).' : 'No files have been added to this project yet.'}</p>}
              </div>
              {d.canUpload && <p className="mt-2 text-xs text-gray-500">Students on this project see these files. Updated {d.files.length ? fmtDateTime(d.files[d.files.length - 1].createdAt) : '—'}.</p>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
