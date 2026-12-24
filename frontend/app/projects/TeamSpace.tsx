'use client';

// A student's published team: their board's notices and meeting links, and
// a text chat with teammates (read by staff).

import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { FiBell, FiCalendar, FiExternalLink, FiLoader, FiMessageSquare, FiSend, FiShield } from 'react-icons/fi';
import apiClient from '@/app/lib/apiClient';
import { BoardPost, ChatMessage, errorOf, fmtDateTime } from './types';
import { FileList } from './ProjectDetail';

type Feed = { board: string | null; chatOpen: boolean; posts: BoardPost[]; messages: ChatMessage[] };

export default function TeamSpace({ roundId }: { roundId: string }) {
  const [feed, setFeed] = useState<Feed | null>(null);
  const load = useCallback(() => apiClient.get(`/projects/rounds/${roundId}/team-feed`)
    .then(({ data }) => setFeed(data))
    .catch(() => setFeed((f) => f || { board: null, chatOpen: false, posts: [], messages: [] })), [roundId]);
  useEffect(() => {
    load();
    // New messages and notices without reloading the page.
    const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 15000);
    return () => clearInterval(t);
  }, [load]);

  if (!feed) return <div className="flex justify-center py-6"><FiLoader className="h-5 w-5 animate-spin text-gray-400" /></div>;
  return (
    <>
      <Notices posts={feed.posts} board={feed.board} />
      <Chat roundId={roundId} feed={feed} reload={load} />
    </>
  );
}

export function PostItem({ p, children }: { p: BoardPost; children?: React.ReactNode }) {
  const meeting = p.kind === 'MEETING';
  return (
    <li className={`rounded-xl border p-4 ${meeting ? 'border-blue-200 bg-blue-50/50' : 'border-gray-200 bg-white'}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-semibold text-gray-900">
            {meeting ? <FiCalendar className="h-4 w-4 flex-none text-blue-600" /> : <FiBell className="h-4 w-4 flex-none text-amber-600" />}
            {p.title}
          </p>
          {meeting && p.meetingAt && <p className="mt-0.5 text-sm font-medium text-blue-800">{fmtDateTime(p.meetingAt)}</p>}
        </div>
        {children}
      </div>
      {p.body && <p className="mt-2 whitespace-pre-line text-sm text-gray-700">{p.body}</p>}
      {p.link && (
        <a href={p.link} target="_blank" rel="noopener noreferrer"
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-blue-700">
          <FiExternalLink className="h-4 w-4" /> {meeting ? 'Join meeting' : 'Open link'}
        </a>
      )}
      {p.files && p.files.length > 0 && <div className="mt-3"><FileList files={p.files} /></div>}
      <p className="mt-2 text-xs text-gray-400">
        Board {p.board}{p.teamId ? ' · your team only' : ''} · posted {fmtDateTime(p.createdAt)}{p.author ? ` · ${p.author}` : ''}
      </p>
    </li>
  );
}

function Notices({ posts, board }: { posts: BoardPost[]; board: string | null }) {
  // Meetings from two hours ago onwards stay at the top.
  const [now] = useState(() => Date.now());
  const upcoming = posts.filter((p) => p.kind === 'MEETING' && p.meetingAt && new Date(p.meetingAt).getTime() > now - 2 * 3600 * 1000)
    .sort((a, b) => new Date(a.meetingAt!).getTime() - new Date(b.meetingAt!).getTime());
  const rest = posts.filter((p) => !upcoming.includes(p));
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
      <h2 className="flex items-center gap-2 text-base font-bold text-gray-900"><FiBell className="h-4 w-4 text-amber-600" /> Board {board || ''} notices &amp; meetings</h2>
      {!posts.length ? <p className="mt-2 text-sm text-gray-500">Nothing from your board yet. Meeting links and notices will appear here.</p> : (
        <ul className="mt-3 space-y-3">
          {[...upcoming, ...rest].map((p) => <PostItem key={p.id} p={p} />)}
        </ul>
      )}
    </section>
  );
}

function Chat({ roundId, feed, reload }: { roundId: string; feed: Feed; reload: () => Promise<void> }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const count = feed.messages.length;
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [count]);
  const send = async () => {
    if (!text.trim()) return;
    setBusy(true);
    try {
      await apiClient.post(`/projects/rounds/${roundId}/team-messages`, { body: text });
      setText('');
      await reload();
    } catch (e) {
      toast.error(errorOf(e, 'Could not send'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
      <h2 className="flex items-center gap-2 text-base font-bold text-gray-900"><FiMessageSquare className="h-4 w-4 text-blue-600" /> Team chat</h2>
      <p className="mt-2 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
        <FiShield className="mt-0.5 h-4 w-4 flex-none" />
        This chat is monitored by faculty and the programme office. Text only — keep it about the project and be respectful.
      </p>
      <div className="mt-3 max-h-96 space-y-2 overflow-y-auto rounded-xl bg-gray-50 p-3">
        {!feed.messages.length && <p className="py-6 text-center text-sm text-gray-400">No messages yet. Say hello to your team.</p>}
        {feed.messages.map((m) => (
          <ChatBubble key={m.id} m={m} />
        ))}
        <div ref={end} />
      </div>
      {feed.chatOpen ? (
        <div className="mt-3 flex items-end gap-2">
          <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} rows={2} placeholder="Write a message"
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
            className="min-h-[44px] flex-1 resize-none rounded-xl border border-gray-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none" />
          <button type="button" disabled={busy || !text.trim()} onClick={send}
            className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
            {busy ? <FiLoader className="h-4 w-4 animate-spin" /> : <FiSend className="h-4 w-4" />} Send
          </button>
        </div>
      ) : <p className="mt-3 text-sm text-gray-500">The team chat is closed at the moment.</p>}
    </section>
  );
}

export function ChatBubble({ m, staff, onToggle }: { m: ChatMessage; staff?: boolean; onToggle?: () => void }) {
  return (
    <div className={`flex ${m.mine && !staff ? 'justify-end' : 'justify-start'}`}>
      <div className={`max-w-[85%] rounded-2xl px-3 py-2 ${m.mine && !staff ? 'bg-blue-600 text-white' : 'bg-white text-gray-900 shadow-sm'} ${m.hidden ? 'opacity-60' : ''}`}>
        {(!m.mine || staff) && <p className={`text-xs font-semibold ${m.mine && !staff ? 'text-blue-100' : 'text-blue-700'}`}>{m.name}</p>}
        {m.hidden && !staff ? <p className="text-sm italic">This message was removed by staff.</p>
          : <p className="whitespace-pre-wrap break-words text-sm">{m.body}</p>}
        <p className={`mt-0.5 text-[10px] ${m.mine && !staff ? 'text-blue-100' : 'text-gray-400'}`}>
          {fmtDateTime(m.createdAt)}{m.hidden && staff ? ' · hidden from students' : ''}
          {onToggle && <button type="button" onClick={onToggle} className="ml-2 font-semibold text-rose-600 hover:underline">{m.hidden ? 'Show' : 'Hide'}</button>}
        </p>
      </div>
    </div>
  );
}
