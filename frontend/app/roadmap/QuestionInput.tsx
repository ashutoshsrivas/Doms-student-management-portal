'use client';

// The inputs for goal questions that take an answer per line — a count, a
// rating, a month — and the read-only view of any goal answer. Kept apart
// from the orb so the student's screen and the staff's screen draw the same
// answer the same way.

import { useState } from 'react';
import { AnswerValue, ColumnKind, Question, cellKey, fmtCell, fmtMonth, hasAnswer, isHeading, lineOptional, visibleQuestions } from './types';

const asObject = (value: AnswerValue | undefined): Record<string, string> =>
  value && typeof value === 'object' ? value : {};

const scaleOf = (q: Question) => Math.min(10, Math.max(2, Number(q.scaleMax) || 5));

// Digits and at most one decimal point: a count or an amount, nothing else.
const numeric = (raw: string) => {
  const cleaned = raw.replace(/[^\d.]/g, '');
  const [whole, ...rest] = cleaned.split('.');
  return (rest.length ? `${whole}.${rest.join('').slice(0, 2)}` : whole).slice(0, 12);
};

const fieldClass =
  'rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 focus:border-indigo-400 focus:outline-none';

type GridProps = {
  question: Question;
  value: AnswerValue | undefined;
  onChange: (next: Record<string, string>) => void;
};

export function GridInput({ question: q, value, onChange }: GridProps) {
  const current = asObject(value);
  const items = q.options || [];
  const set = (item: string, v: string) => onChange({ ...current, [item]: v });
  const max = scaleOf(q);
  // What they wrote when this was still a free-text question.
  // Remembered for as long as the question is on screen, so the note does
  // not vanish — and shift everything up — the moment they start filling in.
  const [earlier] = useState(typeof value === 'string' && value.trim() ? value : '');

  // The one line of the student's own: stored as "Other: <what>". While the
  // label is still empty the value waits in local state — there is no key to
  // hold it under yet.
  const ownKey = Object.keys(current).find((k) => /^Other:/.test(k)) || '';
  const [ownLabel, setOwnLabel] = useState(ownKey.replace(/^Other:\s*/, ''));
  const [ownValue, setOwnValue] = useState(ownKey ? current[ownKey] : '');
  const writeOwn = (label: string, v: string) => {
    const next = Object.fromEntries(Object.entries(current).filter(([k]) => !/^Other:/.test(k)));
    if (label.trim()) next[`Other: ${label.trim()}`] = v;
    onChange(next);
  };
  const renameOwn = (label: string) => { setOwnLabel(label); writeOwn(label, ownValue); };
  const setOwn = (v: string) => { setOwnValue(v); writeOwn(ownLabel, v); };

  return (
    <div className="mt-3 space-y-2">
      {earlier && (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <span className="font-semibold">Your earlier answer:</span> {earlier}
          <span className="mt-0.5 block text-amber-700">This question has changed — please fill it in again below.</span>
        </p>
      )}

      {q.type === 'ratings' ? (
        <ul className="space-y-2">
          {items.map((item) => {
            const n = Number(current[item] || 0);
            return (
              <li key={item} className="rounded-2xl border border-gray-200 bg-white px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-gray-800">{item}</span>
                  <span
                    className={`flex-none rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${
                      n ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-400'
                    }`}
                  >
                    {n ? `${n} / ${max}` : 'not rated'}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={max}
                  step={1}
                  value={n}
                  aria-label={`${item}, 1 to ${max}`}
                  onChange={(e) => set(item, e.target.value === '0' ? '' : e.target.value)}
                  className="mt-2 w-full cursor-pointer accent-indigo-600"
                />
                <div className="flex justify-between px-0.5 text-[10px] font-semibold text-gray-400">
                  <span>–</span>
                  {Array.from({ length: max }).map((_, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => set(item, String(i + 1))}
                      className={`w-4 text-center hover:text-indigo-600 ${n === i + 1 ? 'text-indigo-600' : ''}`}
                    >
                      {i + 1}
                    </button>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <ul className="divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white">
          {items.map((item) => (
            <li key={item} className="flex flex-col gap-1.5 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <label className="text-sm font-semibold text-gray-800">
                {lineOptional(item) ? item.replace(/\s*\((optional|if applicable)\)\s*$/i, '') : item}
                {lineOptional(item) && <span className="ml-1.5 whitespace-nowrap text-[11px] font-normal text-gray-400">if applicable</span>}
              </label>
              {q.type === 'numbers' ? (
                <input
                  inputMode="decimal"
                  value={current[item] || ''}
                  onChange={(e) => set(item, numeric(e.target.value))}
                  placeholder="0"
                  aria-label={item}
                  className={`${fieldClass} w-full text-right tabular-nums sm:w-28`}
                />
              ) : q.type === 'months' ? (
                <input
                  type="month"
                  value={current[item] || ''}
                  onChange={(e) => set(item, e.target.value)}
                  aria-label={item}
                  className={`${fieldClass} w-full sm:w-44`}
                />
              ) : (
                <input
                  value={current[item] || ''}
                  onChange={(e) => set(item, e.target.value)}
                  maxLength={300}
                  aria-label={item}
                  className={`${fieldClass} w-full sm:w-64`}
                />
              )}
            </li>
          ))}
          {q.allowOther && (
            <li className="flex flex-col gap-1.5 bg-gray-50/60 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <input
                value={ownLabel}
                onChange={(e) => renameOwn(e.target.value)}
                maxLength={150}
                placeholder="Any other — say what (optional)"
                aria-label="Any other, specify"
                className={`${fieldClass} w-full flex-1`}
              />
              {q.type === 'numbers' ? (
                <input inputMode="decimal" value={ownValue} onChange={(e) => setOwn(numeric(e.target.value))}
                  placeholder="0" aria-label="Any other, value" className={`${fieldClass} w-full text-right tabular-nums sm:w-28`} />
              ) : q.type === 'months' ? (
                <input type="month" value={ownValue} onChange={(e) => setOwn(e.target.value)}
                  aria-label="Any other, month" className={`${fieldClass} w-full sm:w-44`} />
              ) : (
                <input value={ownValue} onChange={(e) => setOwn(e.target.value)} maxLength={300}
                  aria-label="Any other, value" className={`${fieldClass} w-full sm:w-64`} />
              )}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

// Rows down the side, a blank per column in each: "Action 1 — what, by when".
export function TableInput({ question: q, value, onChange }: GridProps) {
  const current = asObject(value);
  const [earlier] = useState(typeof value === 'string' && value.trim() ? value : '');
  const set = (key: string, v: string) => onChange({ ...current, [key]: v });
  const cols = q.columns || [];
  const widths: Record<ColumnKind, string> = { text: 'flex-1 min-w-0', number: 'sm:w-28', date: 'sm:w-44', month: 'sm:w-44' };

  return (
    <div className="mt-3 space-y-2">
      {earlier && (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <span className="font-semibold">Your earlier answer:</span> {earlier}
          <span className="mt-0.5 block text-amber-700">This question has changed — please fill it in again below.</span>
        </p>
      )}
      <ul className="space-y-2">
        {(q.options || []).map((row) => (
          <li key={row} className="rounded-2xl border border-gray-200 bg-white px-4 py-3">
            <p className="text-xs font-bold uppercase tracking-wide text-indigo-600">{row}</p>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-end">
              {cols.map((c) => {
                const key = cellKey(row, c.label);
                return (
                  <label key={c.label} className={`block w-full ${widths[c.kind]}`}>
                    <span className="mb-1 block text-[11px] font-semibold text-gray-500">{c.label}</span>
                    {c.kind === 'number' ? (
                      <input inputMode="decimal" value={current[key] || ''} onChange={(e) => set(key, numeric(e.target.value))}
                        placeholder="0" className={`${fieldClass} w-full text-right tabular-nums`} />
                    ) : c.kind === 'text' ? (
                      <input value={current[key] || ''} onChange={(e) => set(key, e.target.value)} maxLength={500}
                        className={`${fieldClass} w-full`} />
                    ) : (
                      <input type={c.kind} value={current[key] || ''} onChange={(e) => set(key, e.target.value)}
                        className={`${fieldClass} w-full`} />
                    )}
                  </label>
                );
              })}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function NumberInput({ value, onChange, onEnter }: {
  value: AnswerValue | undefined;
  onChange: (next: string) => void;
  onEnter?: () => void;
}) {
  return (
    <input
      autoFocus
      inputMode="decimal"
      value={typeof value === 'string' ? value : ''}
      onChange={(e) => onChange(numeric(e.target.value))}
      onKeyDown={(e) => { if (e.key === 'Enter') onEnter?.(); }}
      placeholder="0"
      className="mt-3 w-40 rounded-2xl border border-gray-200 bg-white px-4 py-3 text-lg font-semibold tabular-nums text-gray-900 focus:border-indigo-400 focus:outline-none"
    />
  );
}

// One answer, read-only. `question` may be missing — an answer to a question
// that is no longer in the set is still shown, in whatever shape it has.
export function AnswerView({ question, value, muted }: {
  question?: Question;
  value: AnswerValue | undefined;
  muted?: boolean;
}) {
  const tone = muted ? 'text-gray-600' : 'text-gray-900';
  if (value && typeof value === 'object') {
    if (question?.type === 'table') {
      return (
        <ul className="mt-0.5 space-y-1.5">
          {(question.options || []).map((row) => (
            <li key={row} className={`text-sm ${tone}`}>
              <span className="text-[11px] font-bold uppercase tracking-wide text-gray-400">{row}</span>
              <dl className="grid gap-x-4 sm:grid-cols-2">
                {(question.columns || []).map((c) => (
                  <div key={c.label}>
                    <dt className="text-[11px] text-gray-400">{c.label}</dt>
                    <dd className="font-medium">{fmtCell(String(value[cellKey(row, c.label)] ?? '').trim()) || '—'}</dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
      );
    }
    const listed = question?.options?.length ? question.options : [];
    // The lines the question has, then anything else that was answered —
    // the student's own "Other: …" line, or lines since renamed.
    const items = [...listed, ...Object.keys(value).filter((k) => !listed.includes(k) && String(value[k] ?? '').trim())];
    const max = question ? scaleOf(question) : 5;
    return (
      <ul className="mt-0.5 space-y-1">
        {items.map((item) => {
          const v = String(value[item] ?? '').trim();
          // A sentence (a skill gap and how to close it, an action with its
          // date) goes under its line, not squeezed to the right of it.
          if (v && question?.type !== 'ratings' && question?.type !== 'months' && v.length > 24) {
            return (
              <li key={item} className={`text-sm ${tone}`}>
                <span className="block text-xs font-medium text-gray-500">{item}</span>
                <span className="block whitespace-pre-line break-words">{v}</span>
              </li>
            );
          }
          return (
            <li key={item} className={`flex items-center justify-between gap-3 border-b border-dashed border-gray-200 pb-1 text-sm last:border-0 last:pb-0 ${tone}`}>
              <span className="min-w-0">{item}</span>
              {!v ? (
                <span className="flex-none text-gray-400">—</span>
              ) : question?.type === 'ratings' ? (
                <span className="flex flex-none items-center gap-1.5">
                  <span className="flex gap-0.5" aria-hidden>
                    {Array.from({ length: max }).map((_, i) => (
                      <span key={i} className={`h-1.5 w-3 rounded-full ${i < Number(v) ? 'bg-indigo-500' : 'bg-gray-200'}`} />
                    ))}
                  </span>
                  <span className="w-8 text-right font-semibold tabular-nums">{v}/{max}</span>
                </span>
              ) : (
                <span className="flex-none font-semibold tabular-nums">
                  {question?.type === 'months' ? fmtMonth(v) : fmtCell(v)}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    );
  }
  return <span className={`block whitespace-pre-line break-words text-sm ${tone}`}>{String(value || '').trim() || '—'}</span>;
}

// A student's goal answers for staff to read: numbered questions in the order
// they are asked, grouped under their headings, each answer in its own box.
// Answers to questions no longer asked come last, folded away.
export function GoalAnswers({ questions, answers }: {
  questions: Question[];
  answers: Record<string, AnswerValue>;
}) {
  const asked = visibleQuestions(questions, answers);
  const askedIds = new Set(asked.filter((q) => !isHeading(q)).map((q) => q.id));
  const leftover = Object.entries(answers).filter(([k, v]) => !askedIds.has(k) && hasAnswer(v));
  const sections: { title: string | null; items: Question[] }[] = [{ title: null, items: [] }];
  for (const q of asked) {
    if (isHeading(q)) sections.push({ title: q.label, items: [] });
    else sections[sections.length - 1].items.push(q);
  }
  let n = 0;
  return (
    <div className="space-y-4">
      {sections.filter((sec) => sec.items.length).map((sec, i) => (
        <section key={i}>
          {sec.title && <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-indigo-700">{sec.title}</h4>}
          <dl className="space-y-2">
            {sec.items.map((q) => {
              n += 1;
              const v = answers[q.id];
              return (
                <div key={q.id} className="min-w-0 rounded-xl border border-gray-100 bg-gray-50/80 px-3 py-2.5">
                  <dt className="flex gap-1.5 text-xs leading-snug text-gray-500">
                    <span className="flex-none font-semibold text-indigo-500">Q{n}</span>
                    <span>{q.label}</span>
                  </dt>
                  <dd className="mt-1.5">
                    {hasAnswer(v) ? <AnswerView question={q} value={v} /> : <span className="text-sm italic text-gray-400">Not answered</span>}
                  </dd>
                </div>
              );
            })}
          </dl>
        </section>
      ))}
      {leftover.length > 0 && (
        <details className="rounded-xl border border-dashed border-gray-200 px-3 py-2">
          <summary className="cursor-pointer text-xs font-semibold text-gray-500">
            Answers to questions no longer asked ({leftover.length})
          </summary>
          <dl className="mt-2 space-y-2">
            {leftover.map(([k, v]) => {
              const q = questions.find((x) => x.id === k);
              return (
                <div key={k} className="min-w-0 rounded-xl bg-gray-50 px-3 py-2">
                  <dt className="text-xs text-gray-400">{q?.label || k.replace(/_/g, ' ')}</dt>
                  <dd className="mt-1"><AnswerView question={q} value={v} muted /></dd>
                </div>
              );
            })}
          </dl>
        </details>
      )}
    </div>
  );
}
