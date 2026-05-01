'use client';

import { usePathname } from 'next/navigation';
import Navigation from '@/components/navigation/Navigation';
import AuthGuard from '@/components/AuthGuard';
import { LabProvider } from '@/context/LabContext';
import { DashboardBackground } from '@/components/dashboard/DashboardBackground';

export default function DashboardLayout({
  children,
  modal,
}: {
  children: React.ReactNode;
  modal: React.ReactNode;
}) {
  const pathname = usePathname();
  // The admin section runs its own credential gate (admin email + password +
  // admin secret) and renders its own chrome, so we render it bare without
  // AuthGuard / LabProvider / Navigation. Keeping those would force a regular
  // user session check, which prevents reaching the admin login form.
  if (pathname?.startsWith('/dashboard/admin')) {
    return <>{children}</>;
  }

  return (
    <AuthGuard>
      <LabProvider>
        <div className="min-h-screen flex flex-col relative overflow-hidden">
          <DashboardBackground />
          <div className="relative z-10 flex flex-col min-h-screen">
            <Navigation />
            <div className="flex-1 flex flex-col">{children}</div>
          </div>
          {modal}
        </div>
      </LabProvider>
    </AuthGuard>
  );
}
