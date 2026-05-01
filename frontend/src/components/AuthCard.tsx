"use client";

import { login, register, getCurrentUser, logoutUser, forgotPassword } from "@/lib/api";
import { captureLabCodeFromUrl } from "@/lib/labInvite";

import * as React from "react";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { BookOpen, Loader2, Eye, EyeOff, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { GoogleOAuthProvider, useGoogleLogin, type TokenResponse } from "@react-oauth/google";

export function AuthCard() {
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() || "";
  const isGoogleConfigured = clientId.length > 0;
  return (
    <GoogleOAuthProvider clientId={clientId}>
      <AuthCardInner isGoogleConfigured={isGoogleConfigured} />
    </GoogleOAuthProvider>
  );
}

function AuthCardInner({ isGoogleConfigured }: { isGoogleConfigured: boolean }) {
  const [activeTab, setActiveTab] = useState<"signin" | "signup">("signin");
  const [showPassword, setShowPassword] = useState(false);
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState({
    email: "",
    password: ""
  });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [authenticatedUser, setAuthenticatedUser] = useState<{ email: string } | null>(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [pendingLabCode, setPendingLabCode] = useState<string | null>(null);
  const router = useRouter();

  // Capture #lab_code=... or ?lab_code=... from the landing-page URL and
  // persist it to sessionStorage so it survives the auth + onboarding hop.
  useEffect(() => {
    const code = captureLabCodeFromUrl();
    if (code) {
      setPendingLabCode(code);
      // Default to Sign Up — invite links target new members.
      setActiveTab("signup");
    }
  }, []);

  useEffect(() => {
    if (errorMsg) {
      const timer = setTimeout(() => setErrorMsg(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [errorMsg]);

  useEffect(() => {
    async function checkAuth() {
      const user = await getCurrentUser();
      // Only show "Welcome back" for REAL sessions, not the debug auto-login bypass.
      if (user && !user.is_debug) {
        setAuthenticatedUser(user);
      }
      setIsCheckingAuth(false);
    }
    checkAuth();
  }, []);

  const handleInputChange = (field: keyof typeof formData, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (isLoading) return;

    setIsLoading(true);
    setErrorMsg(null); // Clear previous errors

    try {
      if (activeTab === "signin") {

        await login(formData.email, formData.password);

        // Use full browser navigation so the
        // freshly-set auth cookie is guaranteed to be in the proxy's request.
        window.location.href = "/dashboard";

      } else {

        await register(formData.email, formData.password);

        // Full browser navigation so the auto-login cookie set during
        // registration is guaranteed to be in the proxy's request.
        // Skip the email verification step in onboarding for now.
        window.location.href = `/onboarding?email=${encodeURIComponent(formData.email)}&step=name`;

      }

    } catch (error: any) {
      console.error("Authentication error:", error);
      setErrorMsg(error.message || "An unexpected error occurred. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    setIsLoading(true);
    setErrorMsg(null);
    try {
      await forgotPassword(formData.email);
      setErrorMsg("SUCCESS: Password reset link sent.");
    } catch (error: any) {
      setErrorMsg(error.message || "Failed to send reset email.");
    } finally {
      setIsLoading(false);
    }
  };

  const loginWithGoogle = useGoogleLogin({
    onSuccess: async (tokenResponse: TokenResponse) => {
      setIsLoading(true);
      setErrorMsg(null);
      try {
        const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";
        console.log("Sending Google token to backend:", API_BASE);
        
        const res = await fetch(`${API_BASE}/auth/google`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ access_token: tokenResponse.access_token })
        });
        
        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.detail || "Google login failed");
        }
        
        const data = await res.json();

        // If they are a brand new user, skip email verification and go straight to the name setup!
        // If they are an existing user, take them to the dashboard.
        if (data.is_new_user) {
          window.location.href = "/onboarding/profile";
        } else {
          window.location.href = "/dashboard";
        }
      } catch (e: any) {
        console.error("Google Fetch Error ->", e);
        setErrorMsg("Failed to connect to the backend server. Please check the console.");
        setIsLoading(false);
      }
    },
    onError: () => setErrorMsg("Google login was canceled or failed."),
    onNonOAuthError: (nonOAuthError) => {
      if (nonOAuthError.type === "popup_failed_to_open") {
        setErrorMsg("Popup was blocked. Please allow popups for this site and try again.");
        return;
      }
      setErrorMsg("Google login popup failed. Please try again.");
    }
  });

  return (
    <motion.div
      layout
      className="glass-card w-full max-w-md mx-auto rounded-3xl p-8 relative overflow-hidden shadow-2xl shadow-black/10 dark:shadow-black/40 border-[1.5px] border-border/60 backdrop-blur-2xl"
    >
      {/* Enhanced background glow effects for premiumness */}
      <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-transparent via-primary/60 to-transparent opacity-80 shadow-sm" />
      <div className="absolute -top-40 -right-40 w-80 h-80 bg-gradient-radial from-primary/15 via-primary/5 to-transparent rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-gradient-radial from-accent/12 via-accent/3 to-transparent rounded-full blur-[100px] pointer-events-none" />

      <motion.div layout className="relative z-10">
        <motion.div layout className="flex justify-center mb-8">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-secondary/80 via-secondary to-secondary/60 flex items-center justify-center shadow-inner border border-border/50 ring-1 ring-primary/10">
            <BookOpen className="w-8 h-8 text-primary drop-shadow-sm" />
          </div>
        </motion.div>

        {isCheckingAuth ? (
          <div className="flex justify-center items-center py-12">
            <motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }}>
              <Loader2 className="w-8 h-8 text-primary opacity-50" />
            </motion.div>
          </div>
        ) : authenticatedUser ? (
          <motion.div layout className="flex flex-col items-center gap-6 mt-4">
            <div className="text-center">
              <h3 className="text-2xl font-bold text-foreground">Welcome back!</h3>
              <p className="text-sm text-muted-foreground mt-2">
                Signed in as <span className="font-semibold text-primary">{authenticatedUser.email}</span>
              </p>
            </div>

            {pendingLabCode && (
              <div className="w-full p-3 rounded-xl bg-primary/10 border border-primary/20 flex items-center gap-3">
                <Users className="w-4 h-4 text-primary shrink-0" />
                <p className="text-xs font-medium text-foreground/80">
                  Continuing will join you to lab <span className="font-mono font-bold text-primary">{pendingLabCode}</span>.
                </p>
              </div>
            )}

            <button
              onClick={() => {
                setIsLoading(true);
                router.push("/dashboard");
              }}
              disabled={isLoading}
              className={`w-full py-3.5 rounded-xl font-semibold transition-all hover:-translate-y-0.5 flex items-center justify-center gap-2 ${
                isLoading 
                  ? "bg-secondary text-muted-foreground cursor-not-allowed" 
                  : "bg-gradient-to-r from-primary via-primary to-primary/90 text-primary-foreground shadow-lg shadow-primary/25 hover:shadow-xl hover:shadow-primary/35"
              }`}
            >
              {isLoading && (
                <motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }}>
                  <Loader2 className="w-4 h-4" />
                </motion.div>
              )}
              {isLoading ? "Entering Dashboard..." : "Continue to Dashboard"}
            </button>

            <button
              onClick={async () => {
                await logoutUser();
                setAuthenticatedUser(null);
                setFormData({ email: "", password: "" });
                setActiveTab("signin");
              }}
              className="text-sm text-muted-foreground hover:text-foreground transition-colors underline underline-offset-4 mt-2"
            >
              Sign in with a different account
            </button>
          </motion.div>
        ) : (
          <motion.div>
            {showForgotPassword ? (
              <form onSubmit={handleForgotPassword} noValidate>
                <div className="flex flex-col gap-6">
                  <div className="text-center">
                    <h3 className="text-xl font-bold text-foreground">Reset Password</h3>
                    <p className="text-sm text-muted-foreground mt-2">
                      Enter your email address and we'll send you a link to reset your password.
                    </p>
                  </div>

                  <AnimatePresence>
                    {errorMsg && (
                      <motion.div
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className={`p-4 rounded-xl text-sm font-medium ${
                          errorMsg.startsWith("SUCCESS:") 
                            ? "bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400"
                            : "bg-destructive/10 border border-destructive/20 text-destructive"
                        }`}
                      >
                        {errorMsg.replace("SUCCESS:", "")}
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <div className="space-y-1">
                    <label className="text-sm font-medium text-foreground ml-1">
                      Email Address
                    </label>
                    <input
                      type="email"
                      placeholder="m@example.com"
                      value={formData.email}
                      onChange={(e) => handleInputChange("email", e.target.value)}
                      className="w-full px-4 py-3 rounded-xl bg-background/50 border border-border focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all placeholder:text-muted-foreground/50 shadow-sm hover:shadow-md"
                      required
                    />
                  </div>

                  <div className="flex flex-col gap-3">
                    <button
                      type="submit"
                      disabled={isLoading}
                      className="w-full py-3 rounded-xl bg-primary text-primary-foreground font-semibold shadow-lg shadow-primary/25 hover:shadow-xl hover:shadow-primary/35 transition-all flex items-center justify-center gap-2"
                    >
                      {isLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                      Send Reset Link
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowForgotPassword(false);
                        setErrorMsg(null);
                      }}
                      className="text-sm text-muted-foreground hover:text-foreground transition-colors py-2"
                    >
                      Back to Sign In
                    </button>
                  </div>
                </div>
              </form>
            ) : (
              <>
                <motion.div
                  layout
                  className="flex bg-gradient-to-r from-secondary/40 via-secondary/60 to-secondary/40 p-1 rounded-xl mb-8 relative border border-border/50 shadow-sm backdrop-blur-sm"
                >
                  <div
                    className={`absolute top-1 bottom-1 w-[calc(50%-4px)] bg-gradient-to-b from-background/95 to-background rounded-lg shadow-lg transition-all duration-300 ease-out border border-border/60 ring-1 ring-primary/5 ${activeTab === "signin" ? "left-1" : "left-[calc(50%+2px)]"
                      }`}
                  />
                  <button
                    onClick={() => setActiveTab("signin")}
                    className={`flex-1 py-2 text-sm font-medium z-10 transition-colors ${activeTab === "signin"
                      ? "text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                      }`}
                  >
                    Sign In
                  </button>
                  <button
                    onClick={() => setActiveTab("signup")}
                    className={`flex-1 py-2 text-sm font-medium z-10 transition-colors ${activeTab === "signup"
                      ? "text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                      }`}
                  >
                    Sign Up
                  </button>
                </motion.div>

                {pendingLabCode && (
                  <motion.div
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mb-6 p-3 rounded-xl bg-primary/10 border border-primary/20 flex items-center gap-3"
                  >
                    <Users className="w-4 h-4 text-primary shrink-0" />
                    <p className="text-xs font-medium text-foreground/80">
                      You'll be auto-joined to lab <span className="font-mono font-bold text-primary">{pendingLabCode}</span> after sign{activeTab === "signin" ? " in" : " up"}.
                    </p>
                  </motion.div>
                )}

                <form onSubmit={handleSubmit} noValidate>
                  <AnimatePresence>
                    {errorMsg && (
                      <motion.div
                        initial={{ opacity: 0, y: -10, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        className="mb-6 p-4 rounded-xl bg-destructive/10 border border-destructive/20 flex items-start gap-3 backdrop-blur-md shadow-sm"
                      >
                        <div className="text-destructive mt-0.5">
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>
                        </div>
                        <p className="text-sm font-medium text-destructive/90">{errorMsg}</p>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <motion.div layout className="flex flex-col gap-4">
                    <motion.div layout className="space-y-4">
                      <motion.div layout className="space-y-1">
                        <label className="text-sm font-medium text-foreground ml-1">
                          Email
                        </label>
                        <input
                          type="email"
                          placeholder="m@example.com"
                          value={formData.email}
                          onChange={(e) => handleInputChange("email", e.target.value)}
                          className="w-full px-4 py-3 rounded-xl bg-background/50 border border-border focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all placeholder:text-muted-foreground/50 shadow-sm hover:shadow-md"
                          required
                        />
                      </motion.div>
                      <motion.div layout className="space-y-1">
                        <div className="flex items-center justify-between ml-1">
                          <label className="text-sm font-medium text-foreground">
                            Password
                          </label>
                          {activeTab === "signin" && (
                            <button
                              type="button"
                              onClick={() => setShowForgotPassword(true)}
                              className="text-xs text-primary hover:underline font-medium"
                            >
                              Forgot password?
                            </button>
                          )}
                        </div>
                        <div className="relative">
                          <input
                            type={showPassword ? "text" : "password"}
                            placeholder="••••••••"
                            value={formData.password}
                            onChange={(e) => handleInputChange("password", e.target.value)}
                            className="w-full px-4 py-3 pr-12 rounded-xl bg-background/50 border border-border focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all placeholder:text-muted-foreground/50 shadow-sm hover:shadow-md"
                            required
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                          >
                            {showPassword ? (
                              <EyeOff className="w-5 h-5" />
                            ) : (
                              <Eye className="w-5 h-5" />
                            )}
                          </button>
                        </div>
                      </motion.div>
                    </motion.div>

                    <motion.button
                      layout
                      type="submit"
                      disabled={isLoading}
                      className={`w-full py-3 rounded-xl font-semibold transition-all mt-2 relative overflow-hidden ${isLoading
                        ? "bg-secondary text-muted-foreground cursor-not-allowed"
                        : "bg-gradient-to-r from-primary via-primary to-primary/90 text-primary-foreground shadow-lg shadow-primary/25 hover:shadow-xl hover:shadow-primary/35 hover:-translate-y-0.5 hover:scale-[1.02] active:scale-[0.98]"
                        }`}
                    >
                      {/* Enhanced button glow effect */}
                      {!isLoading && (
                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent opacity-0 hover:opacity-100 transition-opacity duration-300" />
                      )}
                      <span className="flex items-center justify-center gap-2 relative z-10">
                        {isLoading && (
                          <motion.div
                            animate={{ rotate: 360 }}
                            transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                          >
                            <Loader2 className="w-4 h-4" />
                          </motion.div>
                        )}
                        {isLoading
                          ? (activeTab === "signin" ? "Signing in..." : "Creating account...")
                          : (activeTab === "signin" ? "Sign In" : "Create Account")
                        }
                      </span>
                    </motion.button>
                  </motion.div>
                </form>

                <motion.div layout className="relative my-4">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-gradient-to-r from-transparent via-border to-transparent"></div>
                  </div>
                  <div className="relative flex justify-center text-xs uppercase">
                    <span className="bg-gradient-to-r from-card via-card to-card px-3 text-muted-foreground font-medium border-x border-border/30">
                      Or continue with
                    </span>
                  </div>
                </motion.div>

                <motion.div layout className="flex flex-col gap-3">
                  <button
                    onClick={() => {
                      if (!isGoogleConfigured) {
                        setErrorMsg("Google Sign-In is not configured. Add NEXT_PUBLIC_GOOGLE_CLIENT_ID to your frontend .env file.");
                        return;
                      }
                      loginWithGoogle();
                    }}
                    type="button"
                    disabled={isLoading}
                    className="w-full py-3 px-4 rounded-xl bg-gradient-to-br from-secondary/50 via-secondary/70 to-secondary/60 hover:from-secondary/70 hover:via-secondary/90 hover:to-secondary/80 text-foreground font-medium shadow-sm transition-all flex items-center justify-center gap-3 border border-border/50 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-secondary/20 relative overflow-hidden group disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:translate-y-0"
                  >
                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                    <svg
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                      className="relative z-10"
                    >
                      <path
                        d="M22.56 12.25C22.56 11.47 22.49 10.72 22.36 10H12V14.26H17.92C17.66 15.63 16.88 16.78 15.72 17.56V20.32H19.28C21.36 18.4 22.56 15.6 22.56 12.25Z"
                        fill="#4285F4"
                      />
                      <path
                        d="M12 23C14.97 23 17.46 22.02 19.28 20.32L15.72 17.56C14.73 18.22 13.48 18.63 12 18.63C9.13 18.63 6.7 16.69 5.82 14.07H2.15V16.92C3.96 20.53 7.69 23 12 23Z"
                        fill="#34A853"
                      />
                      <path
                        d="M5.82 14.07C5.59 13.39 5.46 12.7 5.46 12C5.46 11.3 5.59 10.61 5.82 9.93V7.08H2.15C1.4 8.58 1 10.25 1 12C1 13.75 1.4 15.42 2.15 16.92L5.82 14.07Z"
                        fill="#FBBC05"
                      />
                      <path
                        d="M12 5.38C13.62 5.38 15.06 5.93 16.2 7.02L19.35 3.87C17.45 2.1 14.96 1 12 1C7.69 1 3.96 3.47 2.15 7.08L5.82 9.93C6.7 7.31 9.13 5.38 12 5.38Z"
                        fill="#EA4335"
                      />
                    </svg>
                    <span className="relative z-10">Google</span>
                  </button>
                </motion.div>
              </>
            )}
          </motion.div>
        )}
      </motion.div>
    </motion.div>
  );
}
