import Navigation from '@/components/navigation/Navigation';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-neutral-50 dark:bg-neutral-950">
      <Navigation />
      <main className="mx-auto px-8 py-10 max-w-[1440px]">{children}</main>
    </div>
  );
}
