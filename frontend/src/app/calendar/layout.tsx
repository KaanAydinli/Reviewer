'use client';

import Navigation from '@/components/navigation/Navigation';
import AuthGuard from '@/components/AuthGuard';
import { LabProvider } from '@/context/LabContext';
import { DashboardBackground } from '@/components/dashboard/DashboardBackground';

export default function CalendarLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGuard>
      <LabProvider>
        <div className="min-h-screen flex flex-col relative overflow-hidden">
          <DashboardBackground />
          <div className="relative z-10 flex flex-col min-h-screen">
            <Navigation />
            <div className="flex-1 flex flex-col">{children}</div>
          </div>
        </div>
      </LabProvider>
    </AuthGuard>
  );
}
