"use client";

import { motion } from "framer-motion";
import { useState } from "react";
import {
  User,
  Mail,
  Shield,
  Bell,
  Palette,
  Calendar,
  FileText,
  Globe,
  KeyRound,
  Link2,
  LifeBuoy,
  LogOut,
  Users,
} from "lucide-react";

export default function AccountSettingsPage() {
  const [darkMode, setDarkMode] = useState(false);
  const [activeSection, setActiveSection] = useState("account");

  const theme = {
    background: darkMode ? "#0b0f0c" : "#f8faf8",
    surface: darkMode ? "#111714" : "#ffffff",
    mutedSurface: darkMode ? "rgba(74,222,128,0.04)" : "rgba(47,125,50,0.04)",
    textPrimary: darkMode ? "#f3f4f6" : "#111827",
    textMuted: darkMode ? "#9ca3af" : "#6b7280",
    border: darkMode ? "#2a2f2c" : "rgba(229,231,235,0.6)",
    primary: darkMode ? "#4ade80" : "#2f7d32",
    secondary: "#059669",
    tertiary: "#0f766e",
    deepLeaf: "#1c451c",
  };

  const sections = [
    { id: "account", label: "Account Information", icon: User },
    { id: "integrations", label: "Integrations", icon: Link2 },
    { id: "ai", label: "AI Review Settings", icon: FileText },
    { id: "notifications", label: "Notifications", icon: Bell },
    { id: "security", label: "Security & Privacy", icon: Shield },
    { id: "labs", label: "Research Labs", icon: Users },
    { id: "appearance", label: "Appearance", icon: Palette },
    { id: "language", label: "Language & Region", icon: Globe },
    { id: "support", label: "Help & Support", icon: LifeBuoy },
  ];

  const SidebarItem = ({ item }: any) => {
    const Icon = item.icon;
    const active = activeSection === item.id;

    return (
      <button
        onClick={() => setActiveSection(item.id)}
        className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm transition-colors"
        style={{
          backgroundColor: active ? theme.mutedSurface : "transparent",
          color: active ? theme.primary : theme.textMuted,
        }}
      >
        <Icon size={18} style={{ color: active ? theme.primary : theme.textMuted }} />
        {item.label}
      </button>
    );
  };

  const SectionContainer = ({ title, description, children }: any) => (
    <motion.div
      key={title}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="rounded-2xl border p-8"
      style={{
        backgroundColor: theme.surface,
        borderColor: theme.border,
        color: theme.textPrimary,
      }}
    >
      <h2 className="text-2xl font-bold tracking-tight mb-2">{title}</h2>
      <p className="text-sm mb-8" style={{ color: theme.textMuted }}>
        {description}
      </p>
      {children}
    </motion.div>
  );

  const Input = (props: any) => (
    <input
      {...props}
      className="w-full rounded-xl px-4 py-3 text-sm border focus:outline-none"
      style={{
        backgroundColor: theme.surface,
        borderColor: theme.border,
        color: theme.textPrimary,
      }}
    />
  );

  const PrimaryButton = ({ children }: any) => (
    <button
      className="px-5 py-2.5 rounded-xl text-sm font-medium transition-all"
      style={{
        backgroundColor: theme.primary,
        color: darkMode ? "#0b0f0c" : "#ffffff",
      }}
    >
      {children}
    </button>
  );

  const OutlineButton = ({ children }: any) => (
    <button
      className="px-5 py-2.5 rounded-xl text-sm font-medium border transition-colors"
      style={{
        borderColor: theme.border,
        color: theme.textPrimary,
      }}
    >
      {children}
    </button>
  );

  const renderContent = () => {
    switch (activeSection) {
      case "account":
        return (
          <SectionContainer
            title="Account Information"
            description="Manage your academic identity, primary email, and connected Google account."
          >
            <div className="grid md:grid-cols-2 gap-6">
              <Input placeholder="Full Name" />
              <Input placeholder="Primary Email" />
              <Input placeholder="Institution / Research Lab" />
              <div className="flex items-center justify-between rounded-xl border px-4 py-3" style={{ borderColor: theme.border }}>
                <div className="flex items-center gap-3 text-sm">
                  <Mail size={16} style={{ color: theme.secondary }} />
                  Connected Google Account
                </div>
                <OutlineButton>Unlink</OutlineButton>
              </div>
            </div>
            <div className="mt-8">
              <PrimaryButton>Save Changes</PrimaryButton>
            </div>
          </SectionContainer>
        );

      case "integrations":
        return (
          <SectionContainer
            title="Connected Services"
            description="Sync your research workflow across external tools and academic platforms."
          >
            <div className="space-y-4">
              <IntegrationRow
                icon={Calendar}
                label="Google Calendar"
                accent={theme.primary}
                action="Sync"
              />
              <IntegrationRow
                icon={FileText}
                label="Overleaf"
                accent={theme.secondary}
                action="Manage"
              />
              <IntegrationRow
                icon={Globe}
                label="Notion"
                accent={theme.tertiary}
                action="Connect"
              />
            </div>
          </SectionContainer>
        );

      case "ai":
        return (
          <SectionContainer
            title="AI Review Preferences"
            description="Define how automated paper reviews behave inside your research environment."
          >
            <ToggleRow label="Enable automated AI paper review" accent={theme.primary} />
            <ToggleRow label="Include methodological critique" accent={theme.secondary} />
            <ToggleRow label="Highlight statistical weaknesses" accent={theme.tertiary} />
          </SectionContainer>
        );

      case "notifications":
        return (
          <SectionContainer
            title="Notifications"
            description="Control communication preferences for reviews, deadlines, and collaboration updates."
          >
            <ToggleRow label="Email review summaries" accent={theme.primary} />
            <ToggleRow label="Calendar reminders for submissions" accent={theme.secondary} />
          </SectionContainer>
        );

      case "security":
        return (
          <SectionContainer
            title="Security & Privacy"
            description="Protect your research data and manage authentication settings."
          >
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3 text-sm">
                  <KeyRound size={16} style={{ color: theme.deepLeaf }} />
                  Change Password
                </div>
                <OutlineButton>Update</OutlineButton>
              </div>
              <ToggleRow label="Two-factor authentication" accent={theme.primary} />
            </div>
          </SectionContainer>
        );

      case "labs":
        return (
          <SectionContainer
            title="Research Lab Membership"
            description="View and manage the labs you are currently affiliated with."
          >
            <div className="flex items-center justify-between rounded-xl border px-4 py-4" style={{ borderColor: theme.border }}>
              <div>
                <p className="text-sm font-medium">AI Systems Research Lab</p>
                <p className="text-xs" style={{ color: theme.textMuted }}>Member · Since 2025</p>
              </div>
              <button className="text-sm" style={{ color: "#dc2626" }}>
                Leave Lab
              </button>
            </div>
          </SectionContainer>
        );

      case "appearance":
        return (
          <SectionContainer
            title="Appearance"
            description="Switch between light and dark academic themes."
          >
            <div className="flex items-center justify-between">
              <span className="text-sm">Dark Mode</span>
              <OutlineButton onClick={() => setDarkMode(!darkMode)}>
                Toggle
              </OutlineButton>
            </div>
          </SectionContainer>
        );

      case "language":
        return (
          <SectionContainer
            title="Language & Localization"
            description="Adjust language, time zone, and regional formatting preferences."
          >
            <div className="grid md:grid-cols-2 gap-6">
              <select
                className="rounded-xl px-4 py-3 text-sm border"
                style={{ backgroundColor: theme.surface, borderColor: theme.border, color: theme.textPrimary }}
              >
                <option>English</option>
                <option>Türkçe</option>
              </select>
              <select
                className="rounded-xl px-4 py-3 text-sm border"
                style={{ backgroundColor: theme.surface, borderColor: theme.border, color: theme.textPrimary }}
              >
                <option>GMT+3 (Istanbul)</option>
                <option>GMT+1 (Amsterdam)</option>
              </select>
            </div>
          </SectionContainer>
        );

      case "support":
        return (
          <SectionContainer
            title="Help & Support"
            description="Access documentation, contact support, or review platform guidelines."
          >
            <div className="space-y-4">
              <OutlineButton>View Documentation</OutlineButton>
              <OutlineButton>Contact Support</OutlineButton>
              <button className="flex items-center gap-2 text-sm" style={{ color: "#dc2626" }}>
                <LogOut size={16} /> Sign Out
              </button>
            </div>
          </SectionContainer>
        );

      default:
        return null;
    }
  };

  const ToggleRow = ({ label, accent }: any) => (
    <div className="flex items-center justify-between py-3">
      <span className="text-sm">{label}</span>
      <input type="checkbox" style={{ accentColor: accent }} />
    </div>
  );

  const IntegrationRow = ({ icon: Icon, label, accent, action }: any) => (
    <div
      className="flex items-center justify-between rounded-xl border px-4 py-4"
      style={{ borderColor: theme.border }}
    >
      <div className="flex items-center gap-3 text-sm">
        <Icon size={18} style={{ color: accent }} />
        {label}
      </div>
      <OutlineButton>{action}</OutlineButton>
    </div>
  );

  return (
    <div className="min-h-screen" style={{ backgroundColor: theme.background }}>
      <div className="max-w-7xl mx-auto px-6 py-16 grid grid-cols-12 gap-12">
        {/* Sidebar */}
        <aside className="col-span-12 md:col-span-4 lg:col-span-3 space-y-2">
          <h1 className="text-3xl font-bold tracking-tight mb-6" style={{ color: theme.textPrimary }}>
            Settings
          </h1>
          <div className="space-y-1">
            {sections.map((item) => (
              <SidebarItem key={item.id} item={item} />
            ))}
          </div>
        </aside>

        {/* Content */}
        <main className="col-span-12 md:col-span-8 lg:col-span-9">
          {renderContent()}
        </main>
      </div>
    </div>
  );
}
