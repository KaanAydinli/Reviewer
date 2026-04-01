import Navigation from '@/components/navigation/Navigation';
import AuthGuard from '@/components/AuthGuard';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGuard>
      <div className="min-h-screen bg-neutral-50 dark:bg-neutral-950 flex flex-col">
        <Navigation />
        <div className="flex-1 flex flex-col">{children}</div>
      </div>
    </AuthGuard>
  );
}
