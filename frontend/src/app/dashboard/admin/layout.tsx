// The admin section has its own layout — it doesn't go through the normal
// AuthGuard or LabProvider because admins manage labs rather than participate
// in them. The admin page handles its own session check internally.
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
