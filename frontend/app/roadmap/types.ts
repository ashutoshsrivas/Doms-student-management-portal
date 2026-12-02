// What one answer looks like. Most are a line of text; a question that takes
// an answer per line (numbers, ratings, months, fields) holds an object
// keyed by that line.
export type AnswerValue = string | Record<string, string>;
export type Answers = Record<string, AnswerValue>;

export type QuestionType =
  | 'text' | 'textarea' | 'choice'
  | 'heading'   // not a question: a title over the questions that follow
  | 'number'    // one number
  | 'numbers'   // a number against each line
  | 'ratings'   // a slider against each line
  | 'months'    // a month and year against each line
  | 'fields';   // a short answer against each line

export type Question = {
  id: string;
  label: string;
  type: QuestionType;
  /** The choices of a choice question, or the lines of a per-line one. */
  options?: string[];
  /** A line of guidance shown under the wording. */
  help?: string;
  /** Top of the scale for ratings. */
  scaleMax?: number;
  required?: boolean;
  /** Only ask this when an earlier choice went one of these ways. */
  showIf?: { questionId: string; values: string[] };
};

export const GRID_TYPES: QuestionType[] = ['numbers', 'ratings', 'months', 'fields'];
export const isGrid = (q: Pick<Question, 'type'>) => GRID_TYPES.includes(q.type);
export const isHeading = (q: Pick<Question, 'type'>) => q.type === 'heading';

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  textarea: 'Long answer',
  text: 'Short answer',
  choice: 'Choice',
  number: 'Number',
  numbers: 'A number per line',
  ratings: 'A rating slider per line',
  months: 'A month and year per line',
  fields: 'A short answer per line',
  heading: 'Heading',
};

// The same test the server applies before it accepts a required answer.
export const isAnswered = (q: Question, value: AnswerValue | undefined): boolean => {
  if (isHeading(q)) return true;
  if (isGrid(q)) {
    if (!value || typeof value !== 'object') return false;
    const items = q.options || [];
    return items.length > 0 && items.every((item) => {
      const v = String(value[item] ?? '').trim();
      return q.type === 'ratings' ? Number(v) >= 1 : v !== '';
    });
  }
  return typeof value === 'string' && value.trim() !== '';
};

// Whether there is anything at all to show for an answer.
export const hasAnswer = (value: AnswerValue | undefined): boolean => {
  if (!value) return false;
  if (typeof value === 'object') return Object.values(value).some((v) => String(v ?? '').trim());
  return String(value).trim() !== '';
};

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const fmtMonth = (value: string) => {
  const m = /^(\d{4})-(\d{2})$/.exec(String(value || ''));
  return m ? `${MONTH_NAMES[Number(m[2]) - 1] || m[2]} ${m[1]}` : value;
};

// Which questions this set of answers calls for. A branch can hang off a
// choice that is itself inside another branch, so this walks in order and
// treats a question whose controller never came up as hidden too. The same
// walk runs on the server — the orb decides what to show, the server decides
// what to require.
export const visibleQuestions = (questions: Question[], answers: Answers): Question[] => {
  const shown = new Map<string, boolean>();
  const out: Question[] = [];
  for (const q of questions || []) {
    let visible = true;
    if (q.showIf?.questionId) {
      const controller = shown.get(q.showIf.questionId);
      visible = !!controller && (q.showIf.values || []).includes(String(answers?.[q.showIf.questionId] ?? ''));
    }
    shown.set(q.id, visible);
    if (visible) out.push(q);
  }
  return out;
};

export type Goal = {
  id?: string;
  title: string;
  answers: Answers;
  targetDate: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  decisionNote?: string;
  approvedByName?: string;
  approvedAt?: string | null;
  createdAt?: string;
};

export type Milestone = {
  id: string;
  academicSessionId?: string;
  /** null = the whole session; set = one student's timeline. */
  userId?: string | null;
  studentName?: string;
  title: string;
  description: string;
  dueDate: string;
  icon: string;
  questions: Question[];
  createdByName?: string;
  createdBy?: string;
  sessionName?: string;
  responseCount?: number;
  canEdit?: boolean;
  myResponse?: { id: string; answers: Record<string, string>; submittedAt: string } | null;
};

export type SelfMilestone = {
  id: string;
  title: string;
  description: string;
  date: string;
  type: 'MILESTONE' | 'ACHIEVEMENT';
  createdAt?: string;
};

export type SessionInfo = {
  id: string;
  name: string;
  startDate: string | null;
  endDate: string | null;
  sectionName?: string;
  isActive?: boolean;
};

export type GoalNotice = {
  id: string;
  title: string;
  reason: string;
  removedByName: string;
  removedAt: string;
};

export type Roadmap = {
  session: SessionInfo | null;
  questions: Question[];
  goal: Goal | null;
  milestones: Milestone[];
  selfMilestones: SelfMilestone[];
  notice?: GoalNotice | null;
  student?: { id: string; name: string; email: string; registrationNumber: string } | null;
};

// Whole days between today and a date. Negative once the date has passed —
// the roadmap shows those as a negative count on purpose.
export const daysUntil = (date: string | null | undefined): number | null => {
  if (!date) return null;
  const target = new Date(`${String(date).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / 86400000);
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Formatted by hand rather than with toLocaleDateString: the server and the
// browser can sit in different locales, and the mismatch breaks hydration.
export const fmtDate = (date: string | null | undefined) => {
  if (!date) return '—';
  const d = new Date(`${String(date).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return '—';
  return `${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};

export const MILESTONE_ICONS = ['target', 'flag', 'book', 'award', 'briefcase', 'users', 'calendar', 'star', 'zap', 'check'] as const;
