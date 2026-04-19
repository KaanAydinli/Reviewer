import AuthGuard from '@/components/AuthGuard';
import { LabProvider } from '@/context/LabContext';

export default function CalendarLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGuard>
      <LabProvider>
        {children}
      </LabProvider>
    </AuthGuard>
  );
}
