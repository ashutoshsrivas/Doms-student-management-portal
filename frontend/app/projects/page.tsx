'use client';

import DashboardLayout from '@/app/components/DashboardLayout';
import ProtectedRoute from '@/app/components/ProtectedRoute';
import useAuthStore from '@/app/store/authStore';
import StudentProjects from './StudentProjects';
import StaffProjects from './StaffProjects';
import { useState } from 'react';
import BoardView from './BoardView';

function Content() {
  const { user } = useAuthStore();
  // Students choose projects; admin, HOD and coordinators run the rounds.
  if (user?.role === 'STUDENT') return <StudentProjects />;
  // Faculty see the published teams and approve swaps for their boards.
  if (!['ADMIN', 'HOD'].includes(user?.role || '')) return <BoardView />;
  return <StaffWithBoards />;
}

// Admin and HOD run the rounds, and can also open the faculty view to post
// notices, read team chats and mark teams.
function StaffWithBoards() {
  const [view, setView] = useState<'manage' | 'boards'>('manage');
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <div className="inline-flex rounded-xl bg-gray-100 p-1">
          {([['manage', 'Manage rounds'], ['boards', 'Faculty view: notices, chats, marking']] as const).map(([k, l]) => (
            <button key={k} type="button" onClick={() => setView(k)}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${view === k ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800'}`}>{l}</button>
          ))}
        </div>
      </div>
      {view === 'manage' ? <StaffProjects /> : <BoardView />}
    </div>
  );
}

export default function ProjectsPage() {
  return (
    <ProtectedRoute requiredRoles={['ADMIN', 'HOD', 'COORDINATOR', 'STUDENT', 'FACULTY', 'CHAIR_HEAD', 'MENTOR', 'PLACEMENT_COORDINATOR', 'TRAINER']}>
      <DashboardLayout>
        <div className="mx-auto w-full min-w-0 max-w-6xl p-4 sm:p-6">
          <Content />
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
