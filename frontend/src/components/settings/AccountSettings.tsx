"use client";

import { motion } from "framer-motion";
import { useMemo, useState } from "react";
import {
  User,
  Mail,
  Shield,
  Bell,
  Calendar,
  FileText,
  Globe,
  KeyRound,
  Link2,
  LifeBuoy,
  LogOut,
  Users,
} from "lucide-react";

type HostMember = {
  user_id: string;
  name: string;
  role: "host" | "attendee";
};

type HostLabSettings = {
  name: string;
  inviteCode: string;
  members: HostMember[];
};

type AttendeeLabSettings = {
  name: string;
};

type AccountSettingsPageProps = {
  isHost?: boolean;
  hostLab?: HostLabSettings;
  attendeeLab?: AttendeeLabSettings;
  onGenerateInviteCode?: () => Promise<void>;
  onRemoveMember?: (attendeeUserId: string) => Promise<void>;
  onLeaveLab?: () => Promise<void>;
  initialFullName?: string;
  initialEmail?: string;
  initialInstitution?: string;
};

export default function AccountSettingsPage({
  isHost = false,
  hostLab,
  attendeeLab,
  onGenerateInviteCode,
  onRemoveMember,
  onLeaveLab,
  initialFullName = "",
  initialEmail = "",
  initialInstitution = "",
}: AccountSettingsPageProps) {
  const [activeSection, setActiveSection] = useState("account");

  const sections = useMemo(
    () => [
    { id: "account", label: "Account Information", icon: User },
    { id: "integrations", label: "Integrations", icon: Link2 },
    { id: "ai", label: "AI Review Settings", icon: FileText },
    { id: "notifications", label: "Notifications", icon: Bell },
    { id: "security", label: "Security & Privacy", icon: Shield },
    { id: "labs", label: isHost ? "Lab Management" : "Research Labs", icon: Users },
    { id: "language", label: "Language & Region", icon: Globe },
    { id: "support", label: "Help & Support", icon: LifeBuoy },
    ],
    [isHost]
  );

  const SidebarItem = ({ item }: any) => {
    const Icon = item.icon;
    const active = activeSection === item.id;

    return (
      <button
        onClick={() => setActiveSection(item.id)}
        className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm transition
        ${
          active
            ? "bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-white"
            : "text-neutral-500 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800"
        }`}
      >
        <Icon size={18} />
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
      className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-8 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white"
    >
      <h2 className="text-2xl font-bold tracking-tight mb-2">{title}</h2>
      <p className="text-sm mb-8 text-neutral-500 dark:text-neutral-400">
        {description}
      </p>
      {children}
    </motion.div>
  );

  const Input = (props: any) => (
    <input
      {...props}
      className="w-full rounded-xl px-4 py-3 text-sm border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white focus:outline-none"
    />
  );

  const PrimaryButton = ({ children, ...props }: any) => (
    <button
      {...props}
      className="px-5 py-2.5 rounded-xl text-sm font-medium transition bg-primary text-white hover:opacity-90 disabled:opacity-60"
    >
      {children}
    </button>
  );

  const OutlineButton = ({ children }: any) => (
    <button className="px-5 py-2.5 rounded-xl text-sm font-medium border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white hover:bg-neutral-50 dark:hover:bg-neutral-800 transition">
      {children}
    </button>
  );

  const ToggleRow = ({ label }: any) => (
    <div className="flex items-center justify-between py-3">
      <span className="text-sm">{label}</span>
      <input type="checkbox" />
    </div>
  );

  const IntegrationRow = ({ icon: Icon, label, action }: any) => (
    <div className="flex items-center justify-between rounded-xl border border-neutral-200 dark:border-neutral-800 px-4 py-4">
      <div className="flex items-center gap-3 text-sm">
        <Icon size={18} />
        {label}
      </div>
      <OutlineButton>{action}</OutlineButton>
    </div>
  );

  const [fullName, setFullName] = useState(initialFullName);
  const [email, setEmail] = useState(initialEmail);
  const [institution, setInstitution] = useState(initialInstitution);

  const renderContent = () => {
    switch (activeSection) {
      case "account":
        return (
          <SectionContainer
            title="Account Information"
            description="Manage your academic identity, primary email, and connected Google account."
          >
            <div className="grid md:grid-cols-2 gap-6">
              <div className="space-y-2">
                 <p className="text-xs font-medium text-neutral-500 ml-1">Full Name</p>
                 <Input value={fullName} onChange={(e: any) => setFullName(e.target.value)} placeholder="Full Name" />
              </div>
              <div className="space-y-2">
                 <p className="text-xs font-medium text-neutral-500 ml-1">Primary Email</p>
                 <Input value={email} onChange={(e: any) => setEmail(e.target.value)} placeholder="Primary Email" />
              </div>
              <div className="space-y-2">
                 <p className="text-xs font-medium text-neutral-500 ml-1">Institution</p>
                 <Input value={institution} onChange={(e: any) => setInstitution(e.target.value)} placeholder="Institution / Research Lab" />
              </div>

              <div className="flex items-center justify-between rounded-xl border border-neutral-200 dark:border-neutral-800 px-4 py-3 h-[52px] mt-auto">
                <div className="flex items-center gap-3 text-sm">
                  <Mail size={16} />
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
            description="Sync your research workflow across external tools."
          >
            <div className="space-y-4">
              <IntegrationRow icon={Calendar} label="Google Calendar" action="Sync" />
              <IntegrationRow icon={FileText} label="Overleaf" action="Manage" />
              <IntegrationRow icon={Globe} label="Notion" action="Connect" />
            </div>
          </SectionContainer>
        );

      case "ai":
        return (
          <SectionContainer
            title="AI Review Preferences"
            description="Define how automated paper reviews behave."
          >
            <ToggleRow label="Enable automated AI paper review" />
            <ToggleRow label="Include methodological critique" />
            <ToggleRow label="Highlight statistical weaknesses" />
          </SectionContainer>
        );

      case "notifications":
        return (
          <SectionContainer
            title="Notifications"
            description="Control communication preferences."
          >
            <ToggleRow label="Email review summaries" />
            <ToggleRow label="Calendar reminders for submissions" />
          </SectionContainer>
        );

      case "security":
        return (
          <SectionContainer
            title="Security & Privacy"
            description="Protect your research data."
          >
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3 text-sm">
                  <KeyRound size={16} />
                  Change Password
                </div>
                <OutlineButton>Update</OutlineButton>
              </div>

              <ToggleRow label="Two-factor authentication" />
            </div>
          </SectionContainer>
        );

      case "labs":
        if (isHost) {
          const attendees = (hostLab?.members ?? []).filter((m) => m.role === "attendee");
          return (
            <SectionContainer
              title="Lab Management"
              description="Manage your current lab members and invite code."
            >
              <div className="space-y-6">
                <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 px-4 py-4">
                  <p className="text-sm font-medium mb-1">Current Lab</p>
                  <p className="text-sm text-neutral-500 dark:text-neutral-400">
                    {hostLab?.name ?? "No hosted lab selected"}
                  </p>
                </div>

                <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 px-4 py-4 space-y-3">
                  <p className="text-sm font-medium">Invite Code</p>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    <span className="text-sm rounded-lg px-3 py-2 bg-neutral-100 dark:bg-neutral-800">
                      {hostLab?.inviteCode ?? "-"}
                    </span>
                    <PrimaryButton
                      type="button"
                      onClick={async () => {
                        if (!onGenerateInviteCode) return;
                        await onGenerateInviteCode();
                      }}
                      disabled={!onGenerateInviteCode}
                    >
                      Generate New Code
                    </PrimaryButton>
                  </div>
                </div>

                <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 px-4 py-4">
                  <p className="text-sm font-medium mb-3">Attendees</p>
                  <div className="space-y-3">
                    {attendees.length === 0 ? (
                      <p className="text-sm text-neutral-500 dark:text-neutral-400">
                        No attendees in this lab.
                      </p>
                    ) : (
                      attendees.map((member) => (
                        <div
                          key={member.user_id}
                          className="flex items-center justify-between rounded-lg border border-neutral-200 dark:border-neutral-800 px-3 py-2"
                        >
                          <span className="text-sm">{member.name}</span>
                          <button
                            className="text-sm text-red-600"
                            onClick={async () => {
                              if (!onRemoveMember) return;
                              await onRemoveMember(member.user_id);
                            }}
                          >
                            Remove
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </SectionContainer>
          );
        }

        return (
          <SectionContainer
            title="Research Lab Membership"
            description="Manage your lab affiliations."
          >
            <div className="flex items-center justify-between rounded-xl border border-neutral-200 dark:border-neutral-800 px-4 py-4">
              <div>
                <p className="text-sm font-medium">{attendeeLab?.name ?? "No joined lab selected"}</p>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  {attendeeLab ? "Member" : "Join a lab from your dashboard"}
                </p>
              </div>

              <button
                className="text-sm text-red-600 disabled:cursor-not-allowed disabled:opacity-40"
                disabled={!attendeeLab || !onLeaveLab}
                onClick={async () => {
                  if (!onLeaveLab) return;
                  const confirmed = window.confirm("Are you sure you want to leave this lab?");
                  if (!confirmed) return;
                  await onLeaveLab();
                }}
              >
                Leave Lab
              </button>
            </div>
          </SectionContainer>
        );

      case "language":
        return (
          <SectionContainer
            title="Language & Localization"
            description="Adjust language and regional formatting."
          >
            <div className="grid md:grid-cols-2 gap-6">
              <select className="rounded-xl px-4 py-3 text-sm border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900">
                <option>English</option>
                <option>Türkçe</option>
              </select>

              <select className="rounded-xl px-4 py-3 text-sm border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900">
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
            description="Access documentation or contact support."
          >
            <div className="space-y-4">
              <OutlineButton>View Documentation</OutlineButton>
              <OutlineButton>Contact Support</OutlineButton>

              <button className="flex items-center gap-2 text-sm text-red-600">
                <LogOut size={16} /> Sign Out
              </button>
            </div>
          </SectionContainer>
        );

      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-neutral-50 dark:bg-neutral-950 transition">
      <div className="max-w-7xl mx-auto px-6 py-16 grid grid-cols-12 gap-12">

        {/* Sidebar */}
        <aside className="col-span-12 md:col-span-4 lg:col-span-3 space-y-2">
          <h1 className="text-3xl font-bold tracking-tight mb-6 text-neutral-900 dark:text-white">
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