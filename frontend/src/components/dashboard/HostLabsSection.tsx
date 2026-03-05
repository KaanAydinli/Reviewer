"use client";

export default function HostLabsSection({ theme, darkMode }: { theme: any, darkMode: boolean }) {
    const copyLabCode = async (code: string) => {
        try {
            await navigator.clipboard.writeText(code);
            alert(`Lab code copied: ${code}`);
        } catch {
            alert("Could not copy the lab code.");
        }
    };

    return (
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
    );
}
