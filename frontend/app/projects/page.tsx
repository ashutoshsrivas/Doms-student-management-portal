'use client';

import DashboardLayout from '@/app/components/DashboardLayout';
import ProtectedRoute from '@/app/components/ProtectedRoute';
import useAuthStore from '@/app/store/authStore';
import StudentProjects from './StudentProjects';
import StaffProjects from './StaffProjects';

function Content() {
  const { user } = useAuthStore();
  // Students choose projects; admin, HOD and coordinators run the rounds.
  return user?.role === 'STUDENT' ? <StudentProjects /> : <StaffProjects />;
}

export default function ProjectsPage() {
  return (
    <ProtectedRoute requiredRoles={['ADMIN', 'HOD', 'STUDENT']}>
      <DashboardLayout>
        <div className="mx-auto w-full min-w-0 max-w-6xl p-4 sm:p-6">
          <Content />
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
