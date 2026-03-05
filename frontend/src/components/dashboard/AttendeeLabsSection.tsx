"use client";

export default function AttendeeLabsSection({ theme, darkMode }: { theme: any, darkMode: boolean }) {
    return (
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
    );
}
