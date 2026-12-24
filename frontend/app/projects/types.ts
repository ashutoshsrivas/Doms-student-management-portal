// Shapes shared by the student and staff project screens.

export type RoundStatus = 'DRAFT' | 'OPEN' | 'CLOSED' | 'PUBLISHED';

export type Project = {
  id: string;
  code: string | null;
  title: string;
  domain: string | null;
  problem: string | null;
  expectedOutput: string | null;
  industryPartner: string | null;
  roles: string | null;
  skills: string | null;
  notes: string | null;
  highlighted: boolean;
  highlightLabel: string | null;
  // TEAM: matched into teams. SELECTION: staff pick students on merit (a list, no teams).
  selectionMode: 'TEAM' | 'SELECTION';
  seats: number | null;
};

export type StaffProject = Project & {
  facultyName: string | null;
  facultyEmail: string | null;
  mentorBoard: string | null;
  maxTeams: number | null;
  sortOrder: number;
  demand: { 1: number; 2: number; 3: number; total: number };
};

export type Preference = { projectId: string; rank: number; proposalId: string | null };

export type Person = { id: string; name: string; registrationNumber: string; email?: string };

export type MemberStatus = 'INVITED' | 'ACCEPTED' | 'DECLINED' | 'LEFT' | 'CANCELLED';

export type StudentProposal = {
  id: string;
  projectId: string;
  isProposer: boolean;
  myStatus: 'PROPOSER' | MemberStatus;
  proposer: Person;
  members: (Person & { status: MemberStatus })[];
};

export type StudentRound = {
  round: {
    id: string;
    title: string;
    instructions: string | null;
    sessionName: string;
    status: RoundStatus;
    isOpen: boolean;
    closesAt: string | null;
    teamSize: number;
    preferenceCount: number;
    swapsOpen?: boolean;
    chatOpen?: boolean;
  };
  projects: Project[];
  preferences: Preference[];
  proposals: StudentProposal[];
  team: { id: string; number: number; projectId: string; board: string | null; boardFaculty?: string[]; members: Person[] } | null;
  selection: { projectId: string; members: Person[] } | null;
  swaps?: Swap[];
};

export type Criterion = { id: string; name: string; max: number; description?: string | null };

export type SharedFile = {
  id: string; name: string; url: string; size: number | null; mimeType: string | null; createdAt: string;
  uploadedBy?: string; canDelete?: boolean;
};

export type BoardPost = {
  id: string; board: string; teamId: string | null; kind: 'MEETING' | 'NOTICE'; title: string; body: string | null;
  link: string | null; meetingAt: string | null; createdAt: string; author?: string; canDelete?: boolean;
  files?: SharedFile[];
};

export const fileSize = (n: number | null) => (!n ? '' : n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
export const FILE_ACCEPT = '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.zip,.jpg,.jpeg,.png,.webp,.gif';

export type ChatMessage = { id: string; userId: string; name: string; mine: boolean; body: string | null; hidden: boolean; createdAt: string };

export type SwapStatus = 'REQUESTED' | 'ACCEPTED' | 'DONE' | 'DECLINED' | 'CANCELLED' | 'REJECTED' | 'VOID';
export type SwapTeam = { id: string; number: number; projectId: string; projectCode: string; projectTitle: string };
export type Swap = {
  id: string;
  status: SwapStatus;
  message: string | null;
  note: string | null;
  createdAt: string;
  decidedAt: string | null;
  requester: Person | null;
  target: Person | null;
  requesterTeam: SwapTeam | null;
  targetTeam: SwapTeam | null;
  // Students: whether each side has been approved; staff: board names and who approved.
  mine?: boolean;
  approvals?: { requester: boolean; target: boolean };
  requesterBoard?: string | null;
  targetBoard?: string | null;
  requesterBoardBy?: string | null;
  targetBoardBy?: string | null;
  requesterBoardAt?: string | null;
  targetBoardAt?: string | null;
  respondedAt?: string | null;
  decidedBy?: string | null;
  canApprove?: ('requester' | 'target')[];
};

export const SWAP_LABEL: Record<SwapStatus, string> = {
  REQUESTED: 'Waiting for the student',
  ACCEPTED: 'Waiting for faculty approval',
  DONE: 'Swapped',
  DECLINED: 'Declined',
  CANCELLED: 'Cancelled',
  REJECTED: 'Not approved',
  VOID: 'No longer possible',
};
export const SWAP_TONE: Record<SwapStatus, string> = {
  REQUESTED: 'bg-amber-50 text-amber-800',
  ACCEPTED: 'bg-blue-50 text-blue-700',
  DONE: 'bg-emerald-50 text-emerald-700',
  DECLINED: 'bg-gray-100 text-gray-600',
  CANCELLED: 'bg-gray-100 text-gray-600',
  REJECTED: 'bg-rose-50 text-rose-700',
  VOID: 'bg-gray-100 text-gray-600',
};

export type MatchSummary = {
  students: number;
  responders: number;
  nonResponders: number;
  placed: number;
  teams: number;
  teamSizes: Record<string, number>;
  byRank: { 1: number; 2: number; 3: number; other: number };
  proposals: number;
  proposalsIntact: number;
  teamSize: number;
  minTeamSize: number;
  teamsPerProject: number;
  overCapacity: { projectId: string; over: number }[];
  teamsByBoard?: Record<string, number>;
  boardsBalanced?: boolean;
  selected?: number;
};

export type StaffRound = {
  id: string;
  academicSessionId: string;
  sessionName: string;
  title: string;
  instructions: string | null;
  status: RoundStatus;
  teamSize: number;
  minTeamSize: number;
  preferenceCount: number;
  teamsPerProject: number | null;
  balanceBoards: boolean;
  swapsOpen?: boolean;
  chatOpen?: boolean;
  rubric?: Criterion[];
  closesAt: string | null;
  matchedAt: string | null;
  matchSummary: MatchSummary | null;
  publishedAt: string | null;
  isOpen: boolean;
  projectCount?: number;
};

export type CohortStudent = {
  id: string;
  name: string;
  email: string;
  registrationNumber: string;
  section: string;
  withdrawn?: boolean;
  preferences?: Preference[];
};

export type Team = {
  id: string;
  projectId: string;
  number: number;
  kind: 'MATCHED' | 'NON_RESPONDER' | 'MANUAL';
  board?: string | null;
  members: { userId: string; matchedRank: number | null; proposalId: string | null }[];
};

export type ManageData = {
  round: StaffRound;
  projects: StaffProject[];
  students: (CohortStudent & { preferences: Preference[] })[];
  people: Record<string, CohortStudent>;
  proposals: { id: string; projectId: string; proposerId: string; createdAt: string; members: { userId: string; status: MemberStatus }[] }[];
  teams: Team[];
  selections: { projectId: string; userId: string; createdAt: string }[];
  rejections: { projectId: string; userId: string }[];
};

export const STATUS_LABEL: Record<RoundStatus, string> = {
  DRAFT: 'Draft',
  OPEN: 'Open to students',
  CLOSED: 'Closed — making teams',
  PUBLISHED: 'Teams published',
};

export const STATUS_TONE: Record<RoundStatus, string> = {
  DRAFT: 'bg-gray-100 text-gray-700',
  OPEN: 'bg-emerald-50 text-emerald-700',
  CLOSED: 'bg-amber-50 text-amber-700',
  PUBLISHED: 'bg-blue-50 text-blue-700',
};

export const ordinal = (n: number) => (n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`);

// "Finance; Analytics & IT" → ["Finance", "Analytics & IT"]
export const domainsOf = (d: string | null) =>
  (d || '').split(/[;,]/).map((x) => x.trim()).filter(Boolean);

export const errorOf = (e: unknown, fallback: string) =>
  (e as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

export const fmtDateTime = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
};
