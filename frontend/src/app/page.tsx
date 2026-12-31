import { Header } from '@/components/Header';
import { AuthCard } from '@/components/AuthCard';
import { WavyScrollLine } from '@/components/WavyLine';
import { FAQ } from '@/components/FAQ';
import { BookOpen } from 'lucide-react';
import Link from 'next/link';

const FEATURES = [
  {
    index: '01',
    title: 'Intelligent Paper Assignment',
    description:
      'Match manuscripts with reviewers based on expertise, availability, and current workload without manual coordination.',
    points: [
      'Expertise-based matching',
      'Real-time availability tracking',
      'Balanced workload distribution',
    ],
  },
  {
    index: '02',
    title: 'Direct Overleaf Integration',
    description:
      'Format checks, reference verification, and AI review comments flow straight into your LaTeX project.',
    points: [
      'Inline comments on specific lines',
      'Venue format and citation checks',
      'Structured review rounds',
    ],
  },
  {
    index: '03',
    title: 'Lab Analytics & Deadlines',
    description:
      'Track review progress, monitor turnaround times, and keep every submission on schedule.',
    points: [
      'Stage-by-stage progress tracking',
      'Reviewer scores and activity history',
      'Shared lab calendar and reminders',
    ],
  },
];

export default function Home() {
  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Header showNavigation={true} />

      {/* Hero Section */}
      <main className="flex-1 shrink-0 flex flex-col lg:flex-row items-center justify-between max-w-6xl mx-auto px-6 py-20 lg:py-28 gap-16 w-full min-h-[calc(100vh-4rem)]">
        {/* Left Side: Copy */}
        <div className="flex-1 flex flex-col justify-center text-center lg:text-left">
          <p className="text-sm font-medium text-primary tracking-wide mb-4">
            Automated Academic Review
          </p>

          <h1 className="text-5xl lg:text-6xl font-semibold tracking-tight text-foreground mb-5 leading-[1.08]">
            Elevate your <br className="hidden lg:block" />
            <span className="text-primary">research labs.</span>
          </h1>

          <p className="text-lg text-muted-foreground max-w-md mx-auto lg:mx-0 leading-relaxed">
            Automated paper reviews and lab management for research teams.
          </p>
        </div>

        {/* Right Side: Auth Card */}
        <div id="auth" className="w-full max-w-md flex items-center justify-center">
          <AuthCard />
        </div>
      </main>

      {/* Pipeline Section */}
      <section
        id="how-it-works"
        className="w-full border-t border-border bg-background pt-20 pb-24 scroll-mt-16"
      >
        <div className="text-center mb-10 px-6">
          <h2 className="text-3xl font-semibold text-foreground mb-3 tracking-tight">
            How it works
          </h2>
          <p className="text-base text-muted-foreground max-w-xl mx-auto">
            From assignment to inline Overleaf comments, every stage stays in one place.
          </p>
        </div>

        <WavyScrollLine />
      </section>

      {/* Features Section */}
      <section
        id="features"
        className="w-full border-t border-border bg-muted/40 py-24 scroll-mt-16"
      >
        <div className="max-w-6xl mx-auto px-6">
          <div className="max-w-2xl mb-14">
            <h2 className="text-3xl font-semibold text-foreground mb-3 tracking-tight">
              Built for research teams
            </h2>
            <p className="text-base text-muted-foreground">
              Everything you need to run internal paper reviews without spreadsheet overhead.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {FEATURES.map((feature) => (
              <div
                key={feature.index}
                className="rounded-2xl border border-border bg-card p-8 flex flex-col justify-between"
              >
                <div>
                  <span className="text-xs font-mono font-medium text-primary">
                    {feature.index}
                  </span>
                  <h3 className="text-lg font-semibold text-foreground mt-3 mb-2">
                    {feature.title}
                  </h3>
                  <p className="text-sm text-muted-foreground leading-relaxed mb-6">
                    {feature.description}
                  </p>
                </div>
                <ul className="space-y-2 text-sm text-muted-foreground border-t border-border pt-5">
                  {feature.points.map((point) => (
                    <li key={point} className="flex items-center gap-2.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section id="faq" className="w-full border-t border-border bg-background py-20 scroll-mt-16">
        <FAQ />
      </section>

      {/* Footer */}
      <footer className="border-t border-border bg-card">
        <div className="max-w-6xl mx-auto px-6 py-10 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-md bg-primary flex items-center justify-center">
              <BookOpen className="w-3.5 h-3.5 text-white" />
            </div>
            <span className="text-base font-semibold tracking-tight text-foreground">
              Re<span className="text-primary">viewer</span>
            </span>
          </div>

          <nav className="flex flex-wrap items-center gap-6 text-sm text-muted-foreground">
            <a href="#how-it-works" className="hover:text-foreground transition-colors">
              How it Works
            </a>
            <a href="#features" className="hover:text-foreground transition-colors">
              Features
            </a>
            <a href="#faq" className="hover:text-foreground transition-colors">
              FAQ
            </a>
            <Link href="/docs" className="hover:text-foreground transition-colors">
              Documentation
            </Link>
          </nav>

          <p className="text-xs text-muted-foreground">© 2026 Reviewer</p>
        </div>
      </footer>
    </div>
  );
}
