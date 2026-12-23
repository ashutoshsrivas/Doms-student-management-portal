'use client';

import DashboardLayout from '@/app/components/DashboardLayout';
import ProtectedRoute from '@/app/components/ProtectedRoute';
import useAuthStore from '@/app/store/authStore';
import StudentProjects from './StudentProjects';
import StaffProjects from './StaffProjects';
import BoardView from './BoardView';

function Content() {
  const { user } = useAuthStore();
  // Students choose projects; admin, HOD and coordinators run the rounds.
  if (user?.role === 'STUDENT') return <StudentProjects />;
  // Faculty see the published teams and approve swaps for their boards.
  if (['FACULTY', 'CHAIR_HEAD', 'MENTOR'].includes(user?.role || '')) return <BoardView />;
  return <StaffProjects />;
}

export default function ProjectsPage() {
  return (
    <ProtectedRoute requiredRoles={['ADMIN', 'HOD', 'COORDINATOR', 'STUDENT', 'FACULTY', 'CHAIR_HEAD', 'MENTOR']}>
      <DashboardLayout>
        <div className="mx-auto w-full min-w-0 max-w-6xl p-4 sm:p-6">
          <Content />
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
