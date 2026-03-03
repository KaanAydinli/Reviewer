import { Header } from "@/components/Header";
import { AuthCard } from "@/components/AuthCard";
import { WavyScrollLine } from "@/components/WavyLine";
import { FAQ } from "@/components/FAQ";
import { Leaf, Clover, Sprout, LeafyGreen } from "lucide-react";
import Link from "next/link";

export default function Home() {
  return (
    <div className="min-h-screen flex flex-col relative bg-background">
      {/* Dynamic Background Elements */}
      <div className="fixed top-0 left-0 w-full h-[100vh] overflow-hidden pointer-events-none z-0">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-primary/20 rounded-full blur-[120px] mix-blend-screen opacity-50 dark:opacity-30"></div>
        <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-accent/20 rounded-full blur-[150px] mix-blend-screen opacity-50 dark:opacity-30"></div>

        {/* Subtle Background Leaf Icon */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 opacity-[0.03] dark:opacity-[0.01]">
          <Leaf
            className="w-[800px] h-[800px] text-foreground"
            strokeWidth={0.5}
          />
        </div>
      </div>

      {/* Header */}
      <Header showNavigation={true} />

      {/* Hero Section */}
      <main className="flex-1 shrink-0 flex flex-col lg:flex-row items-center justify-center max-w-7xl mx-auto px-6 py-24 gap-16 relative z-10 w-full min-h-[calc(100vh-4rem)]">
        {/* Left Side: Copy */}
        <div className="flex-1 flex flex-col justify-center text-center lg:text-left">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-secondary text-sm font-medium text-foreground w-fit mx-auto lg:mx-0 mb-8 border border-border/50 shadow-sm">
            <span className="flex h-2 w-2 rounded-full bg-primary animate-pulse fade-in"></span>
            Automated Academic Review
          </div>

          <h1 className="text-5xl lg:text-7xl font-bold tracking-tighter text-foreground mb-6 leading-[1.1]">
            Elevate your <br className="hidden lg:block" />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary to-accent-foreground dark:to-accent">
              research labs.
            </span>
          </h1>

          <p className="text-xl text-muted-foreground mb-10 max-w-2xl mx-auto lg:mx-0 leading-relaxed font-light">
            Empower hosts and reviewers with automated paper assignments,
            AI-driven feedback integration via Overleaf, and intelligent lab
            management.
          </p>

          <div className="flex flex-col sm:flex-row items-center gap-4 justify-center lg:justify-start">
            <div className="flex -space-x-4">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="w-12 h-12 rounded-full border-2 border-background flex items-center justify-center text-xs font-medium shadow-sm bg-secondary"
                >
                  {i === 1 ? (
                    <Leaf className="w-5 h-5 text-primary" />
                  ) : i === 2 ? (
                    <Clover className="w-5 h-5 text-emerald-600" />
                  ) : i === 3 ? (
                    <Sprout className="w-5 h-5 text-teal-700" />
                  ) : (
                    <LeafyGreen className="w-5 h-5 text-[#1c451c] dark:text-emerald-400" />
                  )}
                </div>
              ))}
            </div>
            <div className="text-sm text-muted-foreground font-medium">
              Join <strong className="text-foreground">top researchers</strong>{" "}
              today
            </div>
          </div>
        </div>

        {/* Right Side: Auth Card container */}
        <div
          id="auth"
          className="flex-1 w-full max-w-md opacity-0 animate-[fade-in-up_1s_ease-out_forwards] flex items-center justify-center h-[500px]"
        >
          <AuthCard />
        </div>
      </main>

      {/* Pipeline Section */}
      <div
        id="how-it-works"
        className="relative z-10 w-full bg-background pt-12 pb-24 scroll-mt-24"
      >
        <div className="text-center mb-8 px-6">
          <h2 className="text-3xl lg:text-4xl font-bold text-foreground mb-4 tracking-tight">
            Seamless AI Pipeline
          </h2>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            From dashboard assignment to Overleaf generation, watch the data
            flow naturally.
          </p>
        </div>

        <WavyScrollLine />
      </div>

      {/* Features Section */}
      <div
        id="features"
        className="relative z-10 w-full bg-muted/30 pt-16 pb-24 scroll-mt-24"
      >
        <div className="max-w-7xl mx-auto px-6">
          <div className="text-center mb-16">
            <h2 className="text-3xl lg:text-4xl font-bold text-foreground mb-4 tracking-tight">
              Powerful Features
            </h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              Everything you need to streamline academic review processes and enhance collaboration.
            </p>
          </div>

          <div className="space-y-16">
            {/* Feature Row 1 */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
              <div>
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-muted/30 backdrop-blur-sm text-primary text-sm font-medium mb-4 border border-border/50">
                  <Leaf className="w-4 h-4" />
                  AI Assignment
                </div>
                <h3 className="text-2xl font-bold text-foreground mb-4">
                  Intelligent Paper Assignment
                </h3>
                <p className="text-lg text-muted-foreground mb-6 ">
                  Our AI algorithms automatically match papers with reviewers based on expertise, availability, and workload. No more manual coordination headaches.
                </p>
                <ul className="space-y-2 text-muted-foreground">
                  <li className="flex items-center gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-primary"></div>
                    Expertise-based matching using semantic analysis
                  </li>
                  <li className="flex items-center gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-primary"></div>
                    Real-time availability tracking
                  </li>
                  <li className="flex items-center gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-primary"></div>
                    Fair workload distribution
                  </li>
                </ul>
              </div>
              <div className="lg:order-2">
                <div className="aspect-[4/3] rounded-2xl p-8 flex items-center justify-center">
                  <div className="text-center">
                    <Leaf className="w-24 h-24 mx-auto text-primary mb-4" />
                    <p className="text-sm text-muted-foreground">AI Assignment Demo</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Feature Row 2 */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
              <div className="lg:order-1">
                <div className="aspect-[4/3] rounded-2xl  p-8 flex items-center justify-center">
                  <div className="text-center">
                    <Clover className="w-24 h-24 mx-auto text-primary mb-4" />
                    <p className="text-sm text-muted-foreground">Overleaf Integration</p>
                  </div>
                </div>
              </div>
              <div className="lg:order-2">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-muted/30 backdrop-blur-sm text-primary text-sm font-medium mb-4 border border-border/50">
                  <Clover className="w-4 h-4" />
                  Integration
                </div>
                <h3 className="text-2xl font-bold text-foreground mb-4">
                  Seamless Overleaf Integration
                </h3>
                <p className="text-lg text-muted-foreground mb-6">
                  Work directly within Overleaf with real-time AI-assisted feedback and collaborative editing features built in.
                </p>
                <ul className="space-y-2 text-muted-foreground">
                  <li className="flex items-center gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-primary"></div>
                    Real-time collaborative editing
                  </li>
                  <li className="flex items-center gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-primary"></div>
                    AI-powered feedback suggestions
                  </li>
                  <li className="flex items-center gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-primary"></div>
                    Version control and change tracking
                  </li>
                </ul>
              </div>
            </div>

            {/* Feature Row 3 */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
              <div>
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-muted/30 backdrop-blur-sm text-primary text-sm font-medium mb-4 border border-border/50">
                  <Sprout className="w-4 h-4" />
                  Analytics
                </div>
                <h3 className="text-2xl font-bold text-foreground mb-4">
                  Comprehensive Analytics
                </h3>
                <p className="text-lg text-muted-foreground mb-6">
                  Track progress, monitor reviewer performance, and gain insights into your lab's productivity with detailed analytics and reporting.
                </p>
                <ul className="space-y-2 text-muted-foreground">
                  <li className="flex items-center gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-primary"></div>
                    Review progress tracking
                  </li>
                  <li className="flex items-center gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-primary"></div>
                    Performance metrics and insights
                  </li>
                  <li className="flex items-center gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-primary"></div>
                    Automated deadline management
                  </li>
                </ul>
              </div>
              <div className="lg:order-2">
                <div className="aspect-[4/3] rounded-2xl  p-8 flex items-center justify-center">
                  <div className="text-center">
                    <LeafyGreen className="w-24 h-24 mx-auto text-primary mb-4" />
                    <p className="text-sm text-muted-foreground">Analytics Dashboard</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* FAQ Section */}
      <div className="relative z-10 w-full bg-background pt-12 pb-24">
        <div id="faq" className="scroll-mt-24">
          <FAQ />
        </div>
      </div>

      {/* Comprehensive Footer */}
      <footer className="relative z-10 border-t border-border bg-card">
        <div className="max-w-7xl mx-auto px-6 py-12 md:py-16">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8 md:gap-12">
            <div className="col-span-1 md:col-span-1">
              <div className="flex items-center gap-2 mb-4">
                <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
                  <Leaf className="w-4 h-4 text-white" />
                </div>
                <span className="text-lg font-bold tracking-tight text-foreground">
                  Overleaf AI
                </span>
              </div>
              <p className="text-sm text-muted-foreground">
                Automating academic rigorousness. Built for modern research
                teams.
              </p>
            </div>
            <div>
              <h3 className="font-semibold text-foreground mb-4">Platform</h3>
              <ul className="space-y-3 text-sm text-muted-foreground">
                <li>
                  <button type="button" className="hover:text-primary transition-colors">
                    Host Dashboard
                  </button>
                </li>
                <li>
                  <button type="button" className="hover:text-primary transition-colors">
                    Reviewer Portal
                  </button>
                </li>
                <li>
                  <button type="button" className="hover:text-primary transition-colors">
                    Overleaf Integration
                  </button>
                </li>
                <li>
                  <button type="button" className="hover:text-primary transition-colors">
                    Pricing
                  </button>
                </li>
              </ul>
            </div>
            <div>
              <h3 className="font-semibold text-foreground mb-4">Resources</h3>
              <ul className="space-y-3 text-sm text-muted-foreground">
                <li>
                  <Link href="/docs" className="hover:text-primary transition-colors">
                    Documentation
                  </Link>
                </li>
                <li>
                  <a
                    href="#faq"
                    className="hover:text-primary transition-colors"
                  >
                    Help Center / FAQ
                  </a>
                </li>
                <li>
                  <button type="button" className="hover:text-primary transition-colors">
                    API Reference
                  </button>
                </li>
                <li>
                  <button type="button" className="hover:text-primary transition-colors">
                    Blog
                  </button>
                </li>
              </ul>
            </div>
            <div>
              <h3 className="font-semibold text-foreground mb-4">Legal</h3>
              <ul className="space-y-3 text-sm text-muted-foreground">
                <li>
                  <button type="button" className="hover:text-primary transition-colors">
                    Privacy Policy
                  </button>
                </li>
                <li>
                  <button type="button" className="hover:text-primary transition-colors">
                    Terms of Service
                  </button>
                </li>
                <li>
                  <button type="button" className="hover:text-primary transition-colors">
                    Cookie Policy
                  </button>
                </li>
              </ul>
            </div>
          </div>
          <div className="border-t border-border mt-12 pt-8 flex flex-col md:flex-row items-center justify-between text-sm text-muted-foreground">
            <p>© 2026 Overleaf AI. All rights reserved.</p>
            <div className="flex gap-4 mt-4 md:mt-0">
              <button type="button" className="hover:text-foreground transition-colors">
                Twitter
              </button>
              <button type="button" className="hover:text-foreground transition-colors">
                LinkedIn
              </button>
              <button type="button" className="hover:text-foreground transition-colors">
                GitHub
              </button>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
