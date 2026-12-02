'use client';

// The inputs for goal questions that take an answer per line — a count, a
// rating, a month — and the read-only view of any goal answer. Kept apart
// from the orb so the student's screen and the staff's screen draw the same
// answer the same way.

import { useState } from 'react';
import { AnswerValue, Question, fmtMonth } from './types';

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
              <label className="text-sm font-semibold text-gray-800">{item}</label>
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
        </ul>
      )}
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
  const tone = muted ? 'text-gray-600' : 'text-gray-800';
  if (value && typeof value === 'object') {
    const items = question?.options?.length ? question.options : Object.keys(value);
    const max = question ? scaleOf(question) : 5;
    return (
      <ul className="mt-0.5 space-y-1">
        {items.map((item) => {
          const v = String(value[item] ?? '').trim();
          return (
            <li key={item} className={`flex items-center justify-between gap-3 text-sm ${tone}`}>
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
                  {question?.type === 'months' ? fmtMonth(v) : v}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    );
  }
  return <span className={`whitespace-pre-line text-sm ${tone}`}>{String(value || '').trim() || '—'}</span>;
}
