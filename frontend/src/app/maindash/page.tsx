"use client";

import { useEffect, useRef, useState } from "react";

export default function Home() {
  const [darkMode, setDarkMode] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const notificationCount = 3;

  const copyLabCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      alert(`Lab code copied: ${code}`);
    } catch {
      alert("Could not copy the lab code.");
    }
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const theme = {
    bg: darkMode ? "#0b0f0c" : "#f8faf8",
    surface: darkMode ? "#111714" : "#ffffff",
    surfaceMuted: darkMode ? "rgba(17,23,20,0.92)" : "rgba(255,255,255,0.92)",
    text: darkMode ? "#f3f4f6" : "#111827",
    muted: darkMode ? "#9ca3af" : "#6b7280",
    border: darkMode ? "rgba(42,47,44,0.9)" : "rgba(229,231,235,0.9)",
    primary: darkMode ? "#4ade80" : "#2f7d32",
    secondary: "#059669",
    tertiary: "#0f766e",
    deepLeaf: "#1c451c",
    chipBgHost: darkMode ? "rgba(74,222,128,0.12)" : "rgba(5,150,105,0.08)",
    chipBgAttendee: darkMode ? "rgba(15,118,110,0.18)" : "rgba(15,118,110,0.08)",
    hoverHost: darkMode ? "rgba(74,222,128,0.08)" : "rgba(47,125,50,0.05)",
    hoverAttendee: darkMode ? "rgba(15,118,110,0.12)" : "rgba(15,118,110,0.05)",
    danger: "#ef4444",
  };

  const iconButtonStyle = {
    borderColor: theme.border,
    backgroundColor: theme.surface,
    color: theme.muted,
  };

  const menuItemStyle = {
    color: theme.text,
  };

  return (
    <main
      className="min-h-screen transition-colors duration-300"
      style={{ backgroundColor: theme.bg, color: theme.text }}
    >
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-sm transition-colors duration-300"
        style={{
          borderColor: theme.border,
          backgroundColor: theme.surfaceMuted,
        }}
      >
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <div className="flex items-center gap-3">
            <div
              className="flex h-11 w-11 items-center justify-center rounded-2xl border"
              style={{
                borderColor: theme.border,
                backgroundColor: darkMode
                  ? "rgba(74,222,128,0.08)"
                  : "rgba(47,125,50,0.07)",
                color: darkMode ? theme.primary : theme.deepLeaf,
              }}
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M8 22h8" />
                <path d="M7 10h10" />
                <path d="M12 15v7" />
                <path d="M12 15a5 5 0 0 0 5-5c0-2-.5-4-2-8H9c-1.5 4-2 6-2 8a5 5 0 0 0 5 5Z" />
              </svg>
            </div>

            <div>
              <p className="text-sm font-semibold tracking-tight">Kadeh Labs</p>
              <p className="text-xs" style={{ color: theme.muted }}>
                Academic workspace
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              className="flex h-10 w-10 items-center justify-center rounded-full border transition hover:-translate-y-[1px]"
              style={iconButtonStyle}
              aria-label="Checklist"
              title="Checklist"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M13 5h8" />
                <path d="M13 12h8" />
                <path d="M13 19h8" />
                <path d="m3 17 2 2 4-4" />
                <rect x="3" y="4" width="6" height="6" rx="1" />
              </svg>
            </button>

            <button
              className="flex h-10 w-10 items-center justify-center rounded-full border transition hover:-translate-y-[1px]"
              style={iconButtonStyle}
              aria-label="Calendar"
              title="Calendar"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M8 2v4" />
                <path d="M16 2v4" />
                <rect width="18" height="18" x="3" y="4" rx="2" />
                <path d="M3 10h18" />
                <path d="M8 14h.01" />
                <path d="M12 14h.01" />
                <path d="M16 14h.01" />
                <path d="M8 18h.01" />
                <path d="M12 18h.01" />
                <path d="M16 18h.01" />
              </svg>
            </button>

            <button
              className="flex h-10 w-10 items-center justify-center rounded-full border transition hover:-translate-y-[1px]"
              style={iconButtonStyle}
              aria-label="Messages"
              title="Messages"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719" />
                <path d="M8 12h.01" />
                <path d="M12 12h.01" />
                <path d="M16 12h.01" />
              </svg>
            </button>

            <button
              className="relative flex h-10 w-10 items-center justify-center rounded-full border transition hover:-translate-y-[1px]"
              style={iconButtonStyle}
              aria-label="Notifications"
              title="Notifications"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M10.268 21a2 2 0 0 0 3.464 0" />
                <path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326" />
              </svg>

              {notificationCount > 0 && (
                <div
                  className="absolute -right-1.5 -top-1.5 flex h-5 min-w-[20px] items-center justify-center rounded-full px-1 text-[10px] font-semibold text-white"
                  style={{ backgroundColor: theme.danger }}
                >
                  {notificationCount}
                </div>
              )}
            </button>

            <div className="relative" ref={menuRef}>
              <button
                onClick={() => setMenuOpen((prev) => !prev)}
                className="flex h-10 w-10 items-center justify-center rounded-full text-sm font-semibold transition"
                style={{
                  backgroundColor: darkMode
                    ? "rgba(74,222,128,0.14)"
                    : "rgba(47,125,50,0.10)",
                  color: theme.primary,
                }}
                aria-label="Profile menu"
              >
                EK
              </button>

              {menuOpen && (
                <div
                  className="absolute right-0 top-12 w-72 rounded-3xl border p-4 shadow-xl"
                  style={{
                    borderColor: theme.border,
                    backgroundColor: theme.surface,
                    boxShadow: darkMode
                      ? "0 18px 40px rgba(0,0,0,0.34)"
                      : "0 18px 40px rgba(17,24,39,0.12)",
                  }}
                >
                  <div className="mb-3 flex flex-col items-center">
                    <div
                      className="mb-3 flex h-14 w-14 items-center justify-center rounded-full border"
                      style={{
                        borderColor: theme.border,
                        color: theme.primary,
                        backgroundColor: darkMode
                          ? "rgba(74,222,128,0.08)"
                          : "rgba(47,125,50,0.06)",
                      }}
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="26"
                        height="26"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M18 20a6 6 0 0 0-12 0" />
                        <circle cx="12" cy="10" r="4" />
                        <circle cx="12" cy="12" r="10" />
                      </svg>
                    </div>
                    <div className="h-px w-full" style={{ backgroundColor: theme.border }} />
                  </div>

                  <div className="space-y-1">
                    <button
                      className="flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left transition hover:opacity-80"
                      style={menuItemStyle}
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M18 20a6 6 0 0 0-12 0" />
                        <circle cx="12" cy="10" r="4" />
                      </svg>
                      <span className="text-sm font-medium">Account Settings</span>
                    </button>

                    <button
                      className="flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left transition hover:opacity-80"
                      style={menuItemStyle}
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="3" y="3" width="7" height="7" rx="1" />
                        <rect x="14" y="3" width="7" height="7" rx="1" />
                        <rect x="3" y="14" width="7" height="7" rx="1" />
                        <rect x="14" y="14" width="7" height="7" rx="1" />
                      </svg>
                      <span className="text-sm font-medium">Dashboard Settings</span>
                    </button>

                    <button
                      className="flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left transition hover:opacity-80"
                      style={menuItemStyle}
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M3 3v18h18" />
                        <path d="M7 14v4" />
                        <path d="M12 10v8" />
                        <path d="M17 6v12" />
                      </svg>
                      <span className="text-sm font-medium">Statistics</span>
                    </button>
                  </div>

                  <div className="my-3 h-px w-full" style={{ backgroundColor: theme.border }} />

                  <div className="space-y-1">
                    <button
                      className="flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left transition hover:opacity-80"
                      style={menuItemStyle}
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20" />
                      </svg>
                      <span className="text-sm font-medium">Documentation</span>
                    </button>

                    <button
                      className="flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left transition hover:opacity-80"
                      style={menuItemStyle}
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="12" cy="12" r="10" />
                        <path d="M9.09 9a3 3 0 1 1 5.82 1c0 2-3 2-3 4" />
                        <path d="M12 17h.01" />
                      </svg>
                      <span className="text-sm font-medium">Support</span>
                    </button>
                  </div>

                  <div className="my-3 h-px w-full" style={{ backgroundColor: theme.border }} />

                  <div className="flex items-center justify-between">
                    <button
                      onClick={() => setDarkMode(false)}
                      className="flex h-10 w-10 items-center justify-center rounded-full border transition"
                      style={{
                        borderColor: theme.border,
                        backgroundColor: !darkMode ? "rgba(47,125,50,0.08)" : theme.surface,
                        color: theme.text,
                      }}
                      aria-label="Light mode"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="12" cy="12" r="4" />
                        <path d="M12 2v2" />
                        <path d="M12 20v2" />
                        <path d="m4.93 4.93 1.41 1.41" />
                        <path d="m17.66 17.66 1.41 1.41" />
                        <path d="M2 12h2" />
                        <path d="M20 12h2" />
                        <path d="m6.34 17.66-1.41 1.41" />
                        <path d="m19.07 4.93-1.41 1.41" />
                      </svg>
                    </button>

                    <button
                      onClick={() => setDarkMode(true)}
                      className="flex h-10 w-10 items-center justify-center rounded-full border transition"
                      style={{
                        borderColor: theme.border,
                        backgroundColor: darkMode ? "rgba(74,222,128,0.12)" : theme.surface,
                        color: theme.text,
                      }}
                      aria-label="Dark mode"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401" />
                      </svg>
                    </button>

                    <button
                      className="rounded-2xl px-4 py-2 text-sm font-medium text-white transition"
                      style={{ backgroundColor: theme.primary }}
                    >
                      Log out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-6 py-10">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-4xl font-bold tracking-tight">Labs</h1>
            <p className="mt-2 text-base" style={{ color: theme.muted }}>
              Manage research spaces, papers, and collaboration in a calm, structured workspace.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span
              className="rounded-full border px-3 py-2 text-sm"
              style={{
                borderColor: theme.border,
                backgroundColor: theme.surface,
                color: theme.muted,
              }}
            >
              3 labs
            </span>

            <button
              className="rounded-full border px-3 py-2 text-sm transition"
              style={{
                borderColor: theme.border,
                backgroundColor: theme.surface,
                color: theme.muted,
              }}
            >
              Sort by name
            </button>
          </div>
        </div>
        <div
  className="-mt-2 mb-4 h-px w-full"
  style={{ backgroundColor: theme.border, opacity: 0.5 }}
/>

        <div className="space-y-10">
          <section>
            <div className="mb-4">
              <span
                className="rounded-full border px-3 py-1 text-sm font-medium"
                style={{
                  borderColor: darkMode ? "rgba(74,222,128,0.28)" : "rgba(5,150,105,0.20)",
                  backgroundColor: theme.chipBgHost,
                  color: darkMode ? theme.primary : theme.secondary,
                }}
              >
                Host
              </span>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              <div
                className="relative rounded-3xl border p-6 pt-8 shadow-sm transition duration-200 hover:-translate-y-[2px]"
                style={{
                  borderColor: theme.border,
                  backgroundColor: theme.surface,
                  boxShadow: darkMode
                    ? "0 8px 24px rgba(0,0,0,0.22)"
                    : "0 8px 24px rgba(17,24,39,0.05)",
                }}
              >
                <div
                  className="absolute -top-3 right-1 flex h-8 min-w-[32px] items-center justify-center rounded-full px-2 text-xs font-semibold text-white"
                  style={{ backgroundColor: theme.danger }}
                >
                  2
                </div>

                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-semibold">Bilsen</h2>
                    <p className="mt-2 text-sm leading-6" style={{ color: theme.muted }}>
                      Your primary hosted lab for paper review, scheduling, and collaborative workflow.
                    </p>
                  </div>

                  <span
                    className="rounded-full px-3 py-1 text-xs font-medium"
                    style={{
                      backgroundColor: darkMode
                        ? "rgba(74,222,128,0.12)"
                        : "rgba(47,125,50,0.08)",
                      color: theme.primary,
                    }}
                  >
                    Active
                  </span>
                </div>

                <div className="mt-8 grid gap-3 sm:grid-cols-3">
                  <button
                    onClick={() => copyLabCode("BLSN-204")}
                    className="rounded-2xl border px-4 py-3 text-left text-sm transition"
                    style={{
                      borderColor: theme.border,
                      backgroundColor: darkMode
                        ? "rgba(74,222,128,0.05)"
                        : "rgba(47,125,50,0.03)",
                    }}
                  >
                    <div className="flex items-center gap-2" style={{ color: theme.primary }}>
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
                        <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
                      </svg>
                      <p className="font-medium">Lab Code</p>
                    </div>
                    <p className="mt-1" style={{ color: theme.muted }}>
                      Copy BLSN-204
                    </p>
                  </button>

                  <div
                    className="rounded-2xl border px-4 py-3"
                    style={{
                      borderColor: theme.border,
                      backgroundColor: theme.surface,
                    }}
                  >
                    <div className="flex items-center gap-2" style={{ color: theme.secondary }}>
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20" />
                      </svg>
                      <p className="text-sm font-medium">Papers</p>
                    </div>
                    <p className="mt-1 text-sm" style={{ color: theme.muted }}>
                      4 papers
                    </p>
                  </div>

                  <div
                    className="rounded-2xl border px-4 py-3"
                    style={{
                      borderColor: theme.border,
                      backgroundColor: theme.surface,
                    }}
                  >
                    <div
                      className="flex items-center gap-2"
                      style={{ color: darkMode ? theme.primary : theme.deepLeaf }}
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M18 20a6 6 0 0 0-12 0" />
                        <circle cx="12" cy="10" r="4" />
                      </svg>
                      <p className="text-sm font-medium">Members</p>
                    </div>
                    <p className="mt-1 text-sm" style={{ color: theme.muted }}>
                      12 people
                    </p>
                  </div>
                </div>
              </div>

              <button
                className="flex min-h-[240px] flex-col items-center justify-center rounded-3xl border border-dashed p-6 text-center shadow-sm transition duration-200 hover:-translate-y-[2px]"
                style={{
                  borderColor: theme.border,
                  backgroundColor: theme.surface,
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = theme.hoverHost;
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = theme.surface;
                }}
              >
                <div
                  className="flex h-12 w-12 items-center justify-center rounded-full text-2xl font-light"
                  style={{
                    backgroundColor: darkMode
                      ? "rgba(74,222,128,0.10)"
                      : "rgba(47,125,50,0.08)",
                    color: theme.primary,
                  }}
                >
                  +
                </div>
                <h3 className="mt-4 text-lg font-semibold">Create New Lab</h3>
                <p className="mt-2 max-w-xs text-sm leading-6" style={{ color: theme.muted }}>
                  Start a new research space for reviews, papers, and meetings.
                </p>
              </button>
            </div>
                    </section>

          <div
            className="h-px w-full"
            style={{ backgroundColor: theme.border, opacity: 0.5 }}
          />

          <section>
            <div className="mb-4">
              <span
                className="rounded-full border px-3 py-1 text-sm font-medium"
                style={{
                  borderColor: darkMode ? "rgba(15,118,110,0.35)" : "rgba(15,118,110,0.18)",
                  backgroundColor: theme.chipBgAttendee,
                  color: theme.tertiary,
                }}
              >
                Attendee
              </span>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              <div
                className="relative rounded-3xl border p-6 pt-8 shadow-sm transition duration-200 hover:-translate-y-[2px]"
                style={{
                  borderColor: theme.border,
                  backgroundColor: theme.surface,
                  boxShadow: darkMode
                    ? "0 8px 24px rgba(0,0,0,0.22)"
                    : "0 8px 24px rgba(17,24,39,0.05)",
                }}
              >
                <div
                  className="absolute -top-3 right-1 flex h-8 min-w-[32px] items-center justify-center rounded-full px-2 text-xs font-semibold text-white"
                  style={{ backgroundColor: theme.danger }}
                >
                  1
                </div>

                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-semibold">Kadeh</h2>
                    <p className="mt-2 text-sm leading-6" style={{ color: theme.muted }}>
                      A collaborative lab you joined for discussions, reviews, and shared research updates.
                    </p>
                  </div>

                  <span
                    className="rounded-full px-3 py-1 text-xs font-medium"
                    style={{
                      backgroundColor: darkMode
                        ? "rgba(15,118,110,0.18)"
                        : "rgba(15,118,110,0.08)",
                      color: theme.tertiary,
                    }}
                  >
                    Joined
                  </span>
                </div>

                <div className="mt-8 grid gap-3 sm:grid-cols-2">
                  <div
                    className="rounded-2xl border px-4 py-3"
                    style={{
                      borderColor: theme.border,
                      backgroundColor: theme.surface,
                    }}
                  >
                    <div className="flex items-center gap-2" style={{ color: theme.secondary }}>
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20" />
                      </svg>
                      <p className="text-sm font-medium">Papers</p>
                    </div>
                    <p className="mt-1 text-sm" style={{ color: theme.muted }}>
                      3 papers
                    </p>
                  </div>

                  <div
                    className="rounded-2xl border px-4 py-3"
                    style={{
                      borderColor: theme.border,
                      backgroundColor: theme.surface,
                    }}
                  >
                    <div className="flex items-center gap-2" style={{ color: theme.tertiary }}>
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M18 20a6 6 0 0 0-12 0" />
                        <circle cx="12" cy="10" r="4" />
                      </svg>
                      <p className="text-sm font-medium">Members</p>
                    </div>
                    <p className="mt-1 text-sm" style={{ color: theme.muted }}>
                      8 people
                    </p>
                  </div>
                </div>
              </div>

              <button
                className="flex min-h-[240px] flex-col items-center justify-center rounded-3xl border border-dashed p-6 text-center shadow-sm transition duration-200 hover:-translate-y-[2px]"
                style={{
                  borderColor: theme.border,
                  backgroundColor: theme.surface,
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = theme.hoverAttendee;
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = theme.surface;
                }}
              >
                <div
                  className="flex h-12 w-12 items-center justify-center rounded-full text-2xl font-light"
                  style={{
                    backgroundColor: darkMode
                      ? "rgba(15,118,110,0.16)"
                      : "rgba(15,118,110,0.08)",
                    color: theme.tertiary,
                  }}
                >
                  +
                </div>
                <h3 className="mt-4 text-lg font-semibold">Join Lab</h3>
                <p className="mt-2 max-w-xs text-sm leading-6" style={{ color: theme.muted }}>
                  Enter an invitation code to join an existing academic lab.
                </p>
              </button>
            </div>
          </section>
        </div>
      </section>
    </main>
  );
}