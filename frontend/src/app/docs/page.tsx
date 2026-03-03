import { Header } from "@/components/Header";
import { Book, Search, ArrowRight } from "lucide-react";
import Link from "next/link";

export default function Docs() {
  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <Header showDocsBreadcrumb={true} />

      <div className="max-w-7xl mx-auto px-6 py-8">
        <div className="flex gap-8">
          {/* Sidebar */}
          <aside className="w-64 shrink-0">
            <div className="sticky top-24">
              {/* Search */}
              <div className="relative mb-8">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search docs..."
                  className="w-full pl-10 pr-4 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
                />
              </div>

              {/* Navigation */}
              <nav className="space-y-1">
                <div className="pb-3">
                  <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
                    Getting Started
                  </h3>
                  <ul className="space-y-1">
                    <li>
                      <a
                        href="#quick-start"
                        className="flex items-center px-3 py-2 text-sm text-foreground bg-primary/10 rounded-md font-medium"
                      >
                        Quick Start
                      </a>
                    </li>
                    <li>
                      <a
                        href="#installation"
                        className="flex items-center px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-muted rounded-md transition-colors"
                      >
                        Installation
                      </a>
                    </li>
                    <li>
                      <a
                        href="#configuration"
                        className="flex items-center px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-muted rounded-md transition-colors"
                      >
                        Configuration
                      </a>
                    </li>
                  </ul>
                </div>

                <div className="pb-3">
                  <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
                    Core Features
                  </h3>
                  <ul className="space-y-1">
                    <li>
                      <a
                        href="#ai-assignment"
                        className="flex items-center px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-muted rounded-md transition-colors"
                      >
                        AI Assignment
                      </a>
                    </li>
                    <li>
                      <a
                        href="#overleaf-integration"
                        className="flex items-center px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-muted rounded-md transition-colors"
                      >
                        Overleaf Integration
                      </a>
                    </li>
                    <li>
                      <a
                        href="#analytics"
                        className="flex items-center px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-muted rounded-md transition-colors"
                      >
                        Analytics Dashboard
                      </a>
                    </li>
                  </ul>
                </div>

                <div className="pb-3">
                  <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
                    API Reference
                  </h3>
                  <ul className="space-y-1">
                    <li>
                      <a
                        href="#authentication"
                        className="flex items-center px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-muted rounded-md transition-colors"
                      >
                        Authentication
                      </a>
                    </li>
                    <li>
                      <a
                        href="#endpoints"
                        className="flex items-center px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-muted rounded-md transition-colors"
                      >
                        API Endpoints
                      </a>
                    </li>
                    <li>
                      <a
                        href="#webhooks"
                        className="flex items-center px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-muted rounded-md transition-colors"
                      >
                        Webhooks
                      </a>
                    </li>
                  </ul>
                </div>

                <div className="pb-3">
                  <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
                    Support
                  </h3>
                  <ul className="space-y-1">
                    <li>
                      <a
                        href="#troubleshooting"
                        className="flex items-center px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-muted rounded-md transition-colors"
                      >
                        Troubleshooting
                      </a>
                    </li>
                    <li>
                      <Link
                        href="/#faq"
                        className="flex items-center px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-muted rounded-md transition-colors"
                      >
                        FAQ
                      </Link>
                    </li>
                  </ul>
                </div>
              </nav>
            </div>
          </aside>

          {/* Main Content */}
          <main className="flex-1 min-w-0">
            <div className="prose prose-slate dark:prose-invert max-w-none">
              {/* Hero Section */}
              <div className="mb-12">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center">
                    <Book className="w-6 h-6 text-primary" />
                  </div>
                  <div>
                    <h1 className="text-3xl font-bold text-foreground mb-1">Documentation</h1>
                    <p className="text-lg text-muted-foreground">
                      Everything you need to get started with Overleaf AI
                    </p>
                  </div>
                </div>
              </div>

              {/* Quick Start Section */}
              <section id="quick-start" className="mb-12">
                <h2 className="text-2xl font-bold text-foreground mb-4">Quick Start</h2>
                <p className="text-muted-foreground mb-6">
                  Get up and running with Overleaf AI in just a few minutes. Follow this guide to set up your first project and start automating your research workflow.
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
                  <div className="p-4 border border-border rounded-lg bg-card">
                    <h3 className="font-semibold text-foreground mb-2">For Research Hosts</h3>
                    <p className="text-sm text-muted-foreground mb-3">
                      Set up your lab dashboard and configure AI-powered paper assignments.
                    </p>
                    <button className="text-primary hover:text-primary/80 text-sm font-medium flex items-center gap-1">
                      Host Setup Guide <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="p-4 border border-border rounded-lg bg-card">
                    <h3 className="font-semibold text-foreground mb-2">For Reviewers</h3>
                    <p className="text-sm text-muted-foreground mb-3">
                      Connect your Overleaf account and start receiving intelligent review assignments.
                    </p>
                    <button className="text-primary hover:text-primary/80 text-sm font-medium flex items-center gap-1">
                      Reviewer Guide <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                <div className="bg-muted/50 border border-border rounded-lg p-6 mb-6">
                  <h4 className="font-semibold text-foreground mb-3">Prerequisites</h4>
                  <ul className="space-y-2 text-sm text-muted-foreground">
                    <li className="flex items-center gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-primary"></div>
                      An active Overleaf account (premium recommended)
                    </li>
                    <li className="flex items-center gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-primary"></div>
                      Administrative access to your research lab/organization
                    </li>
                    <li className="flex items-center gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-primary"></div>
                      Basic understanding of academic review processes
                    </li>
                  </ul>
                </div>
              </section>

              {/* Installation Section */}
              <section id="installation" className="mb-12">
                <h2 className="text-2xl font-bold text-foreground mb-4">Installation</h2>
                <p className="text-muted-foreground mb-6">
                  Overleaf AI is a cloud-based service that integrates directly with your existing Overleaf workflows. No additional software installation is required.
                </p>

                <div className="space-y-4">
                  <div className="bg-card border border-border rounded-lg p-4">
                    <h4 className="font-semibold text-foreground mb-2">Step 1: Account Setup</h4>
                    <p className="text-sm text-muted-foreground">
                      Create your Overleaf AI account and verify your email address. Lab administrators will receive additional setup options.
                    </p>
                  </div>

                  <div className="bg-card border border-border rounded-lg p-4">
                    <h4 className="font-semibold text-foreground mb-2">Step 2: Overleaf Connection</h4>
                    <p className="text-sm text-muted-foreground">
                      Authorize the secure connection between Overleaf AI and your Overleaf account using OAuth 2.0 authentication.
                    </p>
                  </div>

                  <div className="bg-card border border-border rounded-lg p-4">
                    <h4 className="font-semibold text-foreground mb-2">Step 3: Lab Configuration</h4>
                    <p className="text-sm text-muted-foreground">
                      Configure your lab settings, invite team members, and customize AI assignment parameters.
                    </p>
                  </div>
                </div>
              </section>

              {/* Configuration Section */}
              <section id="configuration" className="mb-12">
                <h2 className="text-2xl font-bold text-foreground mb-4">Configuration</h2>
                <p className="text-muted-foreground mb-6">
                  Customize Overleaf AI to match your lab's specific workflow requirements and research focus areas.
                </p>

                <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-4 mb-6">
                  <p className="text-sm text-yellow-800 dark:text-yellow-200">
                    <strong>Note:</strong> Configuration changes may take up to 5 minutes to take effect across all connected services.
                  </p>
                </div>

                <h3 className="text-lg font-semibold text-foreground mb-3">AI Assignment Settings</h3>
                <p className="text-muted-foreground mb-4">
                  Configure how the AI matches papers with reviewers based on your lab's priorities:
                </p>

                <div className="space-y-3 mb-6">
                  <div className="flex items-start gap-3">
                    <div className="w-1.5 h-1.5 rounded-full bg-primary mt-2"></div>
                    <div>
                      <strong className="text-foreground">Expertise Matching:</strong>
                      <span className="text-muted-foreground"> Prioritize subject matter expertise when assigning reviews</span>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <div className="w-1.5 h-1.5 rounded-full bg-primary mt-2"></div>
                    <div>
                      <strong className="text-foreground">Workload Balancing:</strong>
                      <span className="text-muted-foreground"> Distribute assignments evenly across available reviewers</span>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <div className="w-1.5 h-1.5 rounded-full bg-primary mt-2"></div>
                    <div>
                      <strong className="text-foreground">Deadline Optimization:</strong>
                      <span className="text-muted-foreground"> Consider reviewer availability and current commitments</span>
                    </div>
                  </div>
                </div>
              </section>

              {/* Coming Soon Sections */}
              <section className="mb-12">
                <div className="bg-muted/30 border border-dashed border-border rounded-lg p-8 text-center">
                  <Book className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
                  <h3 className="text-lg font-semibold text-foreground mb-2">More Documentation Coming Soon</h3>
                  <p className="text-muted-foreground mb-4">
                    We're actively working on expanding our documentation to include detailed API references, advanced configuration guides, and integration examples.
                  </p>
                  <Link
                    href="/"
                    className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
                  >
                    <ArrowRight className="w-4 h-4" />
                    Back to Home
                  </Link>
                </div>
              </section>
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}