import { motion, AnimatePresence } from "framer-motion";
import { useMemo, useState, useEffect } from "react";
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
  Trash2,
  Loader2,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";
import SlideToReveal from "../ui/SlideToReveal";
import { updateProfile, changePassword, deleteAccount, getCurrentUser, logoutUser, deleteLab } from "@/lib/api";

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

// --- Helper Sub-components (outside to avoid focus loss on re-render) ---

const SectionContainer = ({ title, description, errorMsg, successMsg, children }: any) => (
  <motion.div
    key={title}
    initial={{ opacity: 0, y: 8 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.3 }}
    className="rounded-2xl border border-neutral-200 dark:border-neutral-800 p-8 bg-white dark:bg-neutral-900 shadow-sm"
  >
    <div className="mb-8">
      <h2 className="text-2xl font-bold tracking-tight mb-2 text-neutral-900 dark:text-white">{title}</h2>
      <p className="text-sm text-neutral-500 dark:text-neutral-400">
        {description}
      </p>
    </div>

    <AnimatePresence mode="wait">
      {errorMsg && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          className="mb-6 p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm flex items-center gap-3"
        >
          <AlertTriangle size={18} />
          {errorMsg}
        </motion.div>
      )}
      {successMsg && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          className="mb-6 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-sm flex items-center gap-3"
        >
          <CheckCircle2 size={18} />
          {successMsg}
        </motion.div>
      )}
    </AnimatePresence>

    {children}
  </motion.div>
);

const Input = (props: any) => (
  <input
    {...props}
    className={`w-full rounded-xl px-4 py-3 text-sm border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all ${props.className || ""}`}
  />
);

const PrimaryButton = ({ children, isLoading, ...props }: any) => (
  <button
    {...props}
    className={`px-5 py-2.5 rounded-xl text-sm font-medium transition bg-primary text-white hover:opacity-90 disabled:opacity-60 flex items-center justify-center gap-2 ${props.className || ""}`}
  >
    {isLoading && <Loader2 size={16} className="animate-spin" />}
    {children}
  </button>
);

const OutlineButton = ({ children, ...props }: any) => (
  <button
    {...props}
    className={`px-5 py-2.5 rounded-xl text-sm font-medium border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white hover:bg-neutral-50 dark:hover:bg-neutral-800 transition ${props.className || ""}`}
  >
    {children}
  </button>
);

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
  const [authProvider, setAuthProvider] = useState("local");
  const [isLoading, setIsLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Profile State
  const [fullName, setFullName] = useState(initialFullName);
  const [email, setEmail] = useState(initialEmail);
  const [institution, setInstitution] = useState(initialInstitution);
  const [researchArea, setResearchArea] = useState("");
  const [language, setLanguage] = useState("English");
  const [region, setRegion] = useState("GMT+3 (Istanbul)");

  // Password State
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [pwdData, setPwdData] = useState({ old: "", new: "", confirm: "" });

  // Delete Account State (Attendees only)
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmPwd, setDeleteConfirmPwd] = useState("");

  // Delete Lab State (Hosts only)
  const [showDeleteLabModal, setShowDeleteLabModal] = useState(false);
  const [deleteLabStep, setDeleteLabStep] = useState(1); // 1: Are you sure, 2: Type name
  const [deleteLabNameInput, setDeleteLabNameInput] = useState("");

  // Leave Lab State (Attendees only)
  const [showLeaveLabModal, setShowLeaveLabModal] = useState(false);

  useEffect(() => {
    async function loadUser() {
      try {
        const user = await getCurrentUser();
        if (user) {
          setFullName(user.display_name || "");
          setEmail(user.email || "");
          setInstitution(user.institution || "");
          setResearchArea(user.research_area || "");
          if (user.language) setLanguage(user.language);
          if (user.region) setRegion(user.region);
          if (user.auth_provider) setAuthProvider(user.auth_provider);
        }
      } catch (err) {
        console.error("Settings: Failed to load user profile", err);
      }
    }
    loadUser();
  }, []);

  const handleSaveProfile = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const updated = await updateProfile({
        display_name: fullName,
        institution: institution,
        research_area: researchArea,
        language: language,
        region: region
      });
      
      // Sync to localStorage
      if (updated.display_name) localStorage.setItem('user:displayName', updated.display_name);
      if (updated.institution) localStorage.setItem('user:institution', updated.institution);
      
      setSuccessMsg("Profile settings updated successfully.");
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to update profile.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    console.log("Submit password change", pwdData);
    if (pwdData.new !== pwdData.confirm) {
      setErrorMsg("New passwords do not match.");
      return;
    }
    setIsLoading(true);
    setErrorMsg(null);
    try {
      await changePassword(pwdData.old, pwdData.new);
      setSuccessMsg("Password updated successfully.");
      setTimeout(() => setShowPasswordModal(false), 2000);
      setPwdData({ old: "", new: "", confirm: "" });
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to change password.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenPasswordModal = () => {
    console.log("Opening password modal...");
    setErrorMsg(null);
    setSuccessMsg(null);
    setShowPasswordModal(true);
  };

  const handleDeleteAccount = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      await deleteAccount(deleteConfirmPwd);
      await logoutUser();
      window.location.href = "/"; // Redirect to landing
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to delete account. Incorrect password?");
      setIsLoading(false);
    }
  };

  const handleDeleteLab = async () => {
    if (deleteLabNameInput !== hostLab?.name) {
      setErrorMsg("Lab name does not match.");
      return;
    }
    setIsLoading(true);
    setErrorMsg(null);
    try {
      await deleteLab();
      window.location.href = "/dashboard"; // Redirect to dashboard which will show onboarding
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to delete lab.");
      setIsLoading(false);
    }
  };

  const handleLeaveLabAction = async () => {
    if (!onLeaveLab) return;
    setIsLoading(true);
    setErrorMsg(null);
    try {
      await onLeaveLab();
      setShowLeaveLabModal(false);
      // Success will cause redirect/refresh in the parent component
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to leave lab.");
      setIsLoading(false);
    }
  };

  const sections = useMemo(
    () => [
      { id: "account", label: "Account Information", icon: User },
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
        onClick={() => {
          setActiveSection(item.id);
          setErrorMsg(null);
          setSuccessMsg(null);
        }}
        className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm transition
        ${active
            ? "bg-primary/10 text-primary font-semibold border-r-2 border-primary"
            : "text-neutral-500 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800"
          }`}
      >
        <Icon size={18} />
        {item.label}
      </button>
    );
  };

  const renderContent = () => {
    switch (activeSection) {
      case "account":
        return (
          <SectionContainer
            title="Account Information"
            description="Manage your identity, primary email, and connected Google account."
            errorMsg={errorMsg}
            successMsg={successMsg}
          >
            <div className="grid md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <p className="text-xs font-medium text-neutral-500 ml-1">Full Name</p>
                <Input value={fullName} onChange={(e: any) => setFullName(e.target.value)} placeholder="Full Name" />
              </div>
              <div className="space-y-2 opacity-60">
                <p className="text-xs font-medium text-neutral-500 ml-1">Primary Email (Read-only)</p>
                <Input value={email} readOnly className="cursor-not-allowed bg-neutral-50 dark:bg-neutral-800" />
              </div>
              <div className="space-y-2">
                <p className="text-xs font-medium text-neutral-500 ml-1">Institution / Research Lab</p>
                <Input value={institution} onChange={(e: any) => setInstitution(e.target.value)} placeholder="e.g. Stanford AI Lab" />
              </div>
              <div className="space-y-2">
                <p className="text-xs font-medium text-neutral-500 ml-1">Research Focus</p>
                <Input value={researchArea} onChange={(e: any) => setResearchArea(e.target.value)} placeholder="e.g. NLP, Computer Vision" />
              </div>

              <div className="flex items-center justify-between rounded-xl border border-neutral-200 dark:border-neutral-800 px-4 py-3 h-[52px] mt-auto bg-neutral-50 dark:bg-neutral-800/50">
                <div className="flex items-center gap-3 text-sm text-neutral-600 dark:text-neutral-400">
                  <Mail size={16} />
                  Connected Google Account
                </div>
                <span className="text-xs font-medium text-emerald-600 bg-emerald-500/10 px-2 py-1 rounded-full">Connected</span>
              </div>
            </div>

            <div className="mt-8 pt-6 border-t border-neutral-100 dark:border-neutral-800">
              <PrimaryButton onClick={handleSaveProfile} isLoading={isLoading} disabled={isLoading}>
                Save Changes
              </PrimaryButton>
            </div>
          </SectionContainer>
        );

      case "security":
        return (
          <SectionContainer
            title="Security & Privacy"
            description="Protect your research data and manage access."
            errorMsg={errorMsg}
            successMsg={successMsg}
          >
            <div className="space-y-6">
              <div className="flex items-center justify-between p-4 rounded-xl border border-neutral-200 dark:border-neutral-800">
                <div className="flex items-center gap-3 text-sm">
                  <KeyRound size={18} className="text-primary" />
                  <div>
                    <p className="font-medium">Account Password</p>
                    <p className="text-xs text-neutral-500">Update your account password regularly for safety.</p>
                  </div>
                </div>
                <OutlineButton onClick={handleOpenPasswordModal}>Update</OutlineButton>
              </div>

              <AnimatePresence>
                {showPasswordModal && (
                   <div className="fixed inset-0 z-[60] flex items-center justify-center p-6 bg-black/40 backdrop-blur-sm pointer-events-auto">
                    <motion.div
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      className="w-full max-w-md bg-white dark:bg-neutral-900 rounded-2xl p-8 shadow-2xl border border-neutral-200 dark:border-neutral-800 pointer-events-auto relative z-[70]"
                      onClick={(e: any) => e.stopPropagation()}
                    >
                      <h3 className="text-xl font-bold mb-6">Change Password</h3>
                      
                      <AnimatePresence mode="wait">
                        {errorMsg && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: "auto" }}
                            exit={{ opacity: 0, height: 0 }}
                            className="mb-6 p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm flex items-center gap-3"
                          >
                            <AlertTriangle size={18} />
                            {errorMsg}
                          </motion.div>
                        )}
                        {successMsg && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: "auto" }}
                            exit={{ opacity: 0, height: 0 }}
                            className="mb-6 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-sm flex items-center gap-3"
                          >
                            <CheckCircle2 size={18} />
                            {successMsg}
                          </motion.div>
                        )}
                      </AnimatePresence>

                      {authProvider === 'google' ? (
                        <div className="p-6 bg-secondary/20 rounded-2xl border border-border space-y-4">
                          <div className="flex items-center gap-3 text-primary">
                            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                              <Shield className="w-5 h-5" />
                            </div>
                            <div>
                              <h4 className="font-semibold text-foreground">Google Account Linked</h4>
                              <p className="text-sm text-muted-foreground">You are currently using Google to sign in.</p>
                            </div>
                          </div>
                          <p className="text-sm text-muted-foreground leading-relaxed">
                            To set a password for your account (which allows you to sign in with your email directly), 
                            we will send a secure link to your email address <strong>{email}</strong>.
                          </p>
                          <PrimaryButton 
                            onClick={async () => {
                              try {
                                setIsLoading(true);
                                const { forgotPassword } = await import("@/lib/api");
                                await forgotPassword(email);
                                setSuccessMsg("A password setup link has been sent to your email.");
                              } catch (err: any) {
                                setErrorMsg(err.message || "Failed to send setup link.");
                              } finally {
                                setIsLoading(false);
                              }
                            }}
                            isLoading={isLoading}
                          >
                            Set Account Password
                          </PrimaryButton>
                        </div>
                      ) : (
                        <form onSubmit={handleChangePassword} className="space-y-4">
                          <div className="space-y-1">
                            <label className="text-sm font-medium text-muted-foreground ml-1">Current Password</label>
                            <Input
                              type="password"
                              value={pwdData.old}
                              onChange={(e: any) => setPwdData({ ...pwdData, old: e.target.value })}
                              placeholder="••••••••"
                              required
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-sm font-medium text-muted-foreground ml-1">New Password</label>
                            <Input
                              type="password"
                              value={pwdData.new}
                              onChange={(e: any) => setPwdData({ ...pwdData, new: e.target.value })}
                              placeholder="••••••••"
                              required
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-sm font-medium text-muted-foreground ml-1">Confirm New Password</label>
                            <Input
                              type="password"
                              value={pwdData.confirm}
                              onChange={(e: any) => setPwdData({ ...pwdData, confirm: e.target.value })}
                              placeholder="••••••••"
                              required
                            />
                          </div>
                          <div className="pt-2 flex gap-3">
                            <PrimaryButton type="submit" isLoading={isLoading} disabled={isLoading} className="flex-1">
                              Update Password
                            </PrimaryButton>
                            <OutlineButton type="button" onClick={() => setShowPasswordModal(false)} className="flex-1">
                              Cancel
                            </OutlineButton>
                          </div>
                        </form>
                      )}
                    </motion.div>
                  </div>
                )}
              </AnimatePresence>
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
              errorMsg={errorMsg}
              successMsg={successMsg}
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
                    <SlideToReveal 
                      text={hostLab?.inviteCode ?? "-"} 
                      theme={{ 
                        primary: '#47a141', 
                        border: 'rgba(42,49,66,0.15)',
                        innerBg: 'rgba(255,255,255,0.05)'
                      }} 
                    />
                    <PrimaryButton
                      type="button"
                      onClick={async () => {
                        if (!onGenerateInviteCode) return;
                        setIsLoading(true);
                        await onGenerateInviteCode();
                        setIsLoading(false);
                      }}
                      isLoading={isLoading}
                      disabled={!onGenerateInviteCode || isLoading}
                    >
                      Generate New Code
                    </PrimaryButton>
                  </div>
                </div>

                <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 px-4 py-4">
                  <p className="text-sm font-medium mb-3">Attendees ({attendees.length})</p>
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
                            className="text-xs font-semibold text-red-600 hover:underline"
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
            errorMsg={errorMsg}
            successMsg={successMsg}
          >
            <div className="flex items-center justify-between rounded-xl border border-neutral-200 dark:border-neutral-800 px-4 py-4">
              <div>
                <p className="text-sm font-medium">{attendeeLab?.name ?? "No joined lab selected"}</p>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  {attendeeLab ? "Active Member" : "Join a lab from your dashboard"}
                </p>
              </div>

              <button
                className="text-sm font-semibold text-red-600 disabled:cursor-not-allowed disabled:opacity-40 hover:underline"
                disabled={!attendeeLab || !onLeaveLab}
                onClick={() => setShowLeaveLabModal(true)}
              >
                Leave Lab
              </button>
            </div>

            {/* Leave Lab Confirmation Modal */}
            <AnimatePresence>
              {showLeaveLabModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/60 backdrop-blur-md">
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    className="w-full max-w-md bg-white dark:bg-neutral-900 rounded-2xl p-8 shadow-2xl border border-neutral-200 dark:border-neutral-800 text-center"
                  >
                    <div className="w-16 h-16 rounded-full bg-amber-500/10 flex items-center justify-center mx-auto mb-4">
                      <AlertTriangle size={32} className="text-amber-500" />
                    </div>
                    <h3 className="text-xl font-bold mb-2">Leave this lab?</h3>
                    <p className="text-sm text-neutral-600 dark:text-neutral-400 mb-8">
                      You will lose access to all shared papers and discussion history in <b>{attendeeLab?.name}</b>.
                    </p>
                    <div className="flex gap-3">
                      <button
                        onClick={handleLeaveLabAction}
                        disabled={isLoading}
                        className="flex-1 bg-amber-500 text-white py-2.5 rounded-xl text-sm font-bold hover:bg-amber-600 transition disabled:opacity-50 flex items-center justify-center gap-2"
                      >
                        {isLoading && <Loader2 size={16} className="animate-spin" />}
                        Yes, Leave Lab
                      </button>
                      <button
                        onClick={() => setShowLeaveLabModal(false)}
                        className="flex-1 bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-white py-2.5 rounded-xl text-sm font-bold hover:bg-neutral-200 transition"
                      >
                        Cancel
                      </button>
                    </div>
                  </motion.div>
                </div>
              )}
            </AnimatePresence>
          </SectionContainer>
        );

      case "language":
        return (
          <SectionContainer
            title="Language & Localization"
            description="Adjust language and regional formatting."
            errorMsg={errorMsg}
            successMsg={successMsg}
          >
            <div className="grid md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <p className="text-xs font-medium text-neutral-500 ml-1">Interface Language</p>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full rounded-xl px-4 py-3 text-sm border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white outline-none focus:ring-2 focus:ring-primary/20"
                >
                  <option value="English">English</option>
                  <option value="Türkçe">Türkçe</option>
                </select>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-medium text-neutral-500 ml-1">Timezone / Region</p>
                <select
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  className="w-full rounded-xl px-4 py-3 text-sm border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white outline-none focus:ring-2 focus:ring-primary/20"
                >
                  <option value="GMT+3 (Istanbul)">GMT+3 (Istanbul)</option>
                  <option value="GMT+1 (Amsterdam)">GMT+1 (Amsterdam)</option>
                  <option value="UTC (London)">UTC (London)</option>
                </select>
              </div>
            </div>
            <div className="mt-8 pt-6 border-t border-neutral-100 dark:border-neutral-800">
              <PrimaryButton onClick={handleSaveProfile} isLoading={isLoading} disabled={isLoading}>
                Update Localization
              </PrimaryButton>
            </div>
          </SectionContainer>
        );

      case "support":
        return (
          <SectionContainer
            title="Help & Support"
            description="Access documentation or manage your account status."
            errorMsg={errorMsg}
            successMsg={successMsg}
          >
            <div className="space-y-4">
              <OutlineButton className="w-full text-left justify-start">View Documentation</OutlineButton>
              <OutlineButton className="w-full text-left justify-start">Contact Support</OutlineButton>

              <div className="mt-8 pt-8 border-t border-neutral-100 dark:border-neutral-800">
                <p className="text-sm font-bold text-red-600 mb-2 flex items-center gap-2">
                  <AlertTriangle size={16} /> Danger Zone
                </p>
                
                {isHost ? (
                  <>
                    <p className="text-xs text-neutral-500 mb-4">
                      As a host, you must delete your lab before you can remove your account. This will wipe all data for all members.
                    </p>
                    <button
                      onClick={() => {
                        setShowDeleteLabModal(true);
                        setDeleteLabStep(1);
                        setDeleteLabNameInput("");
                      }}
                      className="flex items-center gap-2 text-sm font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10 px-4 py-2 rounded-lg transition"
                    >
                      <Trash2 size={16} /> Delete Research Lab
                    </button>
                  </>
                ) : (
                  <>
                    <p className="text-xs text-neutral-500 mb-4">
                      Once you delete your account, there is no going back. Please be certain.
                    </p>
                    <button
                      onClick={() => setShowDeleteModal(true)}
                      className="flex items-center gap-2 text-sm font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10 px-4 py-2 rounded-lg transition"
                    >
                      <Trash2 size={16} /> Delete Account
                    </button>
                  </>
                )}
              </div>

              {/* Delete Account Modal (Attendees) */}
              <AnimatePresence>
                {showDeleteModal && (
                  <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/60 backdrop-blur-md">
                    <motion.div
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 20 }}
                      className="w-full max-w-md bg-white dark:bg-neutral-900 rounded-2xl p-8 shadow-2xl border border-red-100 dark:border-red-900/30"
                    >
                      <h3 className="text-xl font-bold text-red-600 mb-4">Delete your account?</h3>
                      <p className="text-sm text-neutral-600 dark:text-neutral-400 mb-6 leading-relaxed">
                        This action is permanent. All your research data, lab memberships, and scores will be wiped. Please enter your password to confirm.
                      </p>
                      <Input
                        type="password"
                        placeholder="Confirm Password"
                        value={deleteConfirmPwd}
                        onChange={(e: any) => setDeleteConfirmPwd(e.target.value)}
                        className="mb-6 border-red-200 focus:ring-red-500/20 focus:border-red-500"
                        required
                      />
                      <div className="flex gap-3">
                        <button
                          onClick={handleDeleteAccount}
                          disabled={isLoading || !deleteConfirmPwd}
                          className="flex-1 bg-red-600 text-white py-2.5 rounded-xl text-sm font-bold hover:bg-red-700 transition disabled:opacity-50 flex items-center justify-center gap-2"
                        >
                          {isLoading && <Loader2 size={16} className="animate-spin" />}
                          Delete Permanently
                        </button>
                        <button
                          onClick={() => setShowDeleteModal(false)}
                          className="flex-1 bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-white py-2.5 rounded-xl text-sm font-bold hover:bg-neutral-200 transition"
                        >
                          Cancel
                        </button>
                      </div>
                    </motion.div>
                  </div>
                )}
              </AnimatePresence>

              {/* Delete Lab Modal (Hosts) */}
              <AnimatePresence>
                {showDeleteLabModal && (
                  <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/60 backdrop-blur-md">
                    <motion.div
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 20 }}
                      className="w-full max-w-md bg-white dark:bg-neutral-900 rounded-2xl p-8 shadow-2xl border border-red-100 dark:border-red-900/30 text-center"
                    >
                      {deleteLabStep === 1 ? (
                        <>
                          <div className="w-16 h-16 rounded-full bg-red-500/10 flex items-center justify-center mx-auto mb-4">
                            <Trash2 size={32} className="text-red-600" />
                          </div>
                          <h3 className="text-xl font-bold text-red-600 mb-2">Delete Research Lab?</h3>
                          <p className="text-sm text-neutral-600 dark:text-neutral-400 mb-8 leading-relaxed">
                            This will permanently delete <b>{hostLab?.name}</b>. All attendees will be removed, and all lab data will be destroyed. This cannot be undone.
                          </p>
                          <div className="flex gap-3">
                            <button
                              onClick={() => setDeleteLabStep(2)}
                              className="flex-1 bg-red-600 text-white py-2.5 rounded-xl text-sm font-bold hover:bg-red-700 transition"
                            >
                              I understand, continue
                            </button>
                            <button
                              onClick={() => setShowDeleteLabModal(false)}
                              className="flex-1 bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-white py-2.5 rounded-xl text-sm font-bold hover:bg-neutral-200 transition"
                            >
                              Cancel
                            </button>
                          </div>
                        </>
                      ) : (
                        <>
                          <h3 className="text-xl font-bold mb-4">Confirm Deletion</h3>
                          <p className="text-sm text-neutral-600 dark:text-neutral-400 mb-6">
                            Please type <span className="font-mono font-bold text-neutral-900 dark:text-white">"{hostLab?.name}"</span> to confirm deletion.
                          </p>
                          <Input
                            type="text"
                            placeholder="Type lab name here"
                            value={deleteLabNameInput}
                            onChange={(e: any) => setDeleteLabNameInput(e.target.value)}
                            className="mb-6 border-red-200 focus:ring-red-500/20 focus:border-red-500"
                            required
                          />
                          <div className="flex gap-3">
                            <button
                              onClick={handleDeleteLab}
                              disabled={isLoading || deleteLabNameInput !== hostLab?.name}
                              className="flex-1 bg-red-600 text-white py-2.5 rounded-xl text-sm font-bold hover:bg-red-700 transition disabled:opacity-50 flex items-center justify-center gap-2"
                            >
                              {isLoading && <Loader2 size={16} className="animate-spin" />}
                              Delete Lab Permanently
                            </button>
                            <button
                              onClick={() => setShowDeleteLabModal(false)}
                              className="flex-1 bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-white py-2.5 rounded-xl text-sm font-bold hover:bg-neutral-200 transition"
                            >
                              Back
                            </button>
                          </div>
                        </>
                      )}
                    </motion.div>
                  </div>
                )}
              </AnimatePresence>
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
        <aside className="col-span-12 md:col-span-4 lg:col-span-3 space-y-2">
          <h1 className="text-3xl font-bold tracking-tight mb-8 text-neutral-900 dark:text-white">
            Settings
          </h1>
          <div className="space-y-1">
            {sections.map((item) => (
              <SidebarItem key={item.id} item={item} />
            ))}
          </div>
        </aside>
        <main className="col-span-12 md:col-span-8 lg:col-span-9">
          {renderContent()}
        </main>
      </div>
    </div>
  );
}