"use client";

import { useTheme } from "next-themes";
import LabsHeader from "@/components/dashboard/LabsHeader";
import HostLabsSection from "@/components/dashboard/HostLabsSection";
import AttendeeLabsSection from "@/components/dashboard/AttendeeLabsSection";
import { useEffect, useState } from "react";

export default function DashboardPage() {
    const { resolvedTheme } = useTheme();

    const [mounted, setMounted] = useState(false);
    useEffect(() => {
        setMounted(true);
    }, []);

    const darkMode = mounted ? resolvedTheme === "dark" : false;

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

    if (!mounted) return null;

    return (
        <main
            className="flex-1 transition-colors duration-300 flex flex-col"
            style={{ backgroundColor: theme.bg, color: theme.text }}
        >
            <section className="mx-auto w-full max-w-6xl px-6 py-10 flex-1">
                <LabsHeader theme={theme} />

                <div
                    className="-mt-2 mb-4 h-px w-full"
                    style={{ backgroundColor: theme.border, opacity: 0.5 }}
                />

                <div className="space-y-10">
                    <HostLabsSection theme={theme} darkMode={darkMode} />

                    <div
                        className="h-px w-full"
                        style={{ backgroundColor: theme.border, opacity: 0.5 }}
                    />

                    <AttendeeLabsSection theme={theme} darkMode={darkMode} />
                </div>
            </section>
        </main>
    );
}
