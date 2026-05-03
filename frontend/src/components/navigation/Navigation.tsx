'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import {
  CalendarFold,
  BellDot,
  Leaf,
  ChevronRight,
  User,
  LogOut,
  Settings,
} from 'lucide-react';
import NotificationPanel from '@/components/notifications/NotificationPanel';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useLab } from '@/context/LabContext';
import { CalendarOverlayModal } from '@/components/CalendarOverlayModal';
import {
  apiUrl,
  deleteNotification,
  getCurrentUser,
  logoutUser,
  markNotificationImportant,
  markNotificationRead,
} from '@/lib/api';

type NotificationItem = {
  id: string;
  type: string;
  message: string;
  created_at: string;
  is_read: boolean;
  is_important?: boolean;
};

type Crumb = { label: string; href: string };

function useBreadcrumbs(): Crumb[] {
  const pathname = usePathname();
  const { role, selectedLabId, labData } = useLab();

  if (!pathname) return [];

  const currentLabName = (() => {
    if (!labData) return null;
    if (labData.hosted_lab && labData.hosted_lab.id === selectedLabId) {
      return labData.hosted_lab.name;
    }
    const joined = labData.joined_labs?.find((l) => l.id === selectedLabId);
    return joined?.name ?? null;
  })();

  const labsHubHref = '/dashboard?view=selector';
  const currentLabHref = role === 'host' ? '/dashboard/lab/host' : '/dashboard/lab/attendee';

  if (pathname.startsWith('/dashboard/lab/') || pathname.match(/^\/dashboard\/labs\//)) {
    const crumbs: Crumb[] = [{ label: 'Lab Dashboard', href: labsHubHref }];
    if (currentLabName) crumbs.push({ label: currentLabName, href: currentLabHref });
    return crumbs;
  }

  if (pathname === '/dashboard') {
    return [{ label: 'Lab Dashboard', href: labsHubHref }];
  }

  if (pathname === '/dashboard/settings') {
    return [{ label: 'Settings', href: '/dashboard/settings' }];
  }

  if (pathname.startsWith('/calendar')) {
    return [{ label: 'Calendar', href: '/calendar' }];
  }

  // removed todo_list route support — no breadcrumb needed

  if (pathname.startsWith('/docs')) {
    return [{ label: 'Docs', href: '/docs' }];
  }

  return [];
}

export default function Navigation() {
  const [showNotifications, setShowNotifications] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loadingNotifications, setLoadingNotifications] = useState(true);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [showCalendar, setShowCalendar] = useState(false);
  // Controls visibility of the profile dropdown menu
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const breadcrumbs = useBreadcrumbs();
  const { labData } = useLab();
  const isOnCalendarPage = pathname?.startsWith('/calendar');
  const isHost = labData?.role === 'host';
  const calLabId = isHost
    ? labData?.hosted_lab?.id
    : (labData?.selected_lab_id ?? labData?.joined_labs?.[0]?.id);

  const iconBtn =
    'hover:bg-neutral-100 dark:hover:bg-neutral-800 p-2 rounded-xl transition text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white';

  // Close the profile dropdown whenever the user clicks outside of it
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        profileMenuRef.current &&
        !profileMenuRef.current.contains(event.target as Node)
      ) {
        setShowProfileMenu(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Calls the backend logout endpoint to clear the HttpOnly cookie, then
  // redirects to the landing / sign-in page using a full navigation so the
  // Next.js middleware re-evaluates the (now empty) cookie immediately.
  async function handleSignOut() {
    setShowProfileMenu(false);
    await logoutUser();
    window.location.href = '/';
  }


  const fetchNotifications = (userId: string) => {
    setLoadingNotifications(true);
    fetch(apiUrl(`/notifications/${userId}`))
      .then((res) => res.json())
      .then((data: NotificationItem[]) => {
        const hydrated = (data || []).map((n) => ({
          ...n,
          is_important: Boolean(n.is_important),
        }));
        setNotifications(hydrated);
      })
      .catch((err) => {
        console.error('Notification fetch error:', err);
      })
      .finally(() => {
        setLoadingNotifications(false);
      });
  };

  useEffect(() => {
    getCurrentUser().then((user) => {
      if (user?.id) setCurrentUserId(user.id);
      if (user?.photo_url) setPhotoUrl(user.photo_url);
      if (user?.display_name) setDisplayName(user.display_name);
    });
  }, []);

  useEffect(() => {
    if (currentUserId) fetchNotifications(currentUserId);
  }, [currentUserId]);

  useEffect(() => {
    if (showNotifications && currentUserId) {
      fetchNotifications(currentUserId);
    }
  }, [showNotifications, currentUserId]);

  const unreadCount = useMemo(
    () => notifications.filter((notification) => !notification.is_read).length,
    [notifications]
  );

  const handleMarkRead = (notificationId: string) => {
    const previous = notifications;
    setNotifications((prev) =>
      prev.map((n) => (n.id === notificationId ? { ...n, is_read: true } : n))
    );

    markNotificationRead(notificationId).catch((err) => {
      console.error('Mark read failed:', err);
      setNotifications(previous);
    });
  };

  const handleDeleteNotification = (notificationId: string) => {
    const previous = notifications;
    setNotifications((prev) => prev.filter((n) => n.id !== notificationId));

    deleteNotification(notificationId).catch((err) => {
      console.error('Delete notification failed:', err);
      setNotifications(previous);
    });
  };

  const handleToggleImportant = (notificationId: string) => {
    const target = notifications.find((n) => n.id === notificationId);
    if (!target) return;
    const nextImportant = !target.is_important;
    const previous = notifications;

    setNotifications((prev) =>
      prev.map((n) =>
        n.id === notificationId ? { ...n, is_important: nextImportant } : n
      )
    );

    markNotificationImportant(notificationId, nextImportant).catch((err) => {
      console.error('Toggle important failed:', err);
      setNotifications(previous);
    });
  };

  const handleMarkAllRead = () => {
    const unreadIds = notifications
      .filter((n) => !n.is_read)
      .map((n) => n.id);

    if (unreadIds.length === 0) return;

    const previous = notifications;
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));

    // Mark all unread as read
    Promise.all(unreadIds.map((id) => markNotificationRead(id))).catch((err) => {
      console.error('Mark all as read failed:', err);
      setNotifications(previous);
    });
  };

  return (
    <>
      <nav className="h-16 bg-white/60 dark:bg-black/40 backdrop-blur-xl border-b border-neutral-200 dark:border-neutral-800/50 px-8 flex items-center justify-between transition sticky top-0 z-50">
        {/* LEFT */}
        <div className="flex items-center gap-1">
          <Link href="/dashboard" className="flex items-center gap-2 hover:opacity-80 transition-opacity">
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center shadow-lg shadow-primary/20">
              <Leaf className="w-4 h-4 text-white" />
            </div>
            <span className="text-xl font-bold tracking-tight text-neutral-900 dark:text-white">
              BilRev
            </span>
          </Link>

          {breadcrumbs.map((crumb, idx) => (
            <span key={`${crumb.href}-${idx}`} className="flex items-center">
              <ChevronRight className="w-4 h-4 text-neutral-400 dark:text-neutral-500 mx-1 flex-shrink-0" />
              <Link
                href={crumb.href}
                className="text-sm text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200 transition-colors"
              >
                {crumb.label}
              </Link>
            </span>
          ))}
        </div>

        {/* RIGHT */}
        <div className="flex items-center gap-6">
          {isOnCalendarPage ? (
            <Link href="/dashboard" className={iconBtn}>
              <CalendarFold size={20} />
            </Link>
          ) : (
            <button
              onClick={() => calLabId && setShowCalendar(true)}
              className={iconBtn}
              title="Open calendar"
            >
              <CalendarFold size={20} />
            </button>
          )}


          <button
            onClick={() => {
              setShowNotifications(true);
            }}
            className={`${iconBtn} relative`}
          >
            <BellDot size={20} />
            {unreadCount > 0 && (
              <span className="absolute -right-1 -top-1 min-w-5 h-5 px-1 rounded-full bg-red-500 text-white text-[10px] leading-5 font-bold text-center">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          <div className="w-px h-6 bg-neutral-200 dark:bg-neutral-700" />
          <ThemeToggle />
          <div className="w-px h-6 bg-neutral-200 dark:bg-neutral-700" />

          {/* Profile / settings dropdown — click the avatar to open */}
          <div className="relative" ref={profileMenuRef}>
            <button
              id="profile-menu-trigger"
              aria-label="Open profile menu"
              aria-expanded={showProfileMenu}
              onClick={() => setShowProfileMenu((prev) => !prev)}
              className="w-9 h-9 rounded-full overflow-hidden bg-neutral-200 dark:bg-neutral-800 flex items-center justify-center text-neutral-800 dark:text-white transition hover:ring-2 hover:ring-primary/20 focus:outline-none focus:ring-2 focus:ring-primary/40"
            >
              {photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={photoUrl}
                  alt={displayName ? `${displayName}'s profile photo` : 'Profile photo'}
                  className="w-full h-full object-cover"
                />
              ) : (
                <User size={20} />
              )}
            </button>

            {/* Dropdown panel */}
            {showProfileMenu && (
              <div
                role="menu"
                className="absolute right-0 top-11 w-48 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 shadow-xl shadow-black/10 dark:shadow-black/40 overflow-hidden z-50"
              >
                {/* Header label */}
                <div className="px-4 py-2.5 border-b border-neutral-100 dark:border-neutral-800">
                  <p className="text-xs font-semibold uppercase tracking-wider text-neutral-400 dark:text-neutral-500 select-none">
                    My Account
                  </p>
                  {displayName && (
                    <p className="mt-0.5 text-sm font-medium text-neutral-900 dark:text-white truncate">
                      {displayName}
                    </p>
                  )}
                </div>

                {/* Settings link */}
                <Link
                  href="/dashboard/settings"
                  role="menuitem"
                  onClick={() => setShowProfileMenu(false)}
                  className="flex items-center gap-3 px-4 py-3 text-sm text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
                >
                  <Settings size={16} className="text-neutral-400 dark:text-neutral-500" />
                  Settings
                </Link>

                {/* Divider */}
                <div className="h-px bg-neutral-100 dark:bg-neutral-800" />

                {/* Sign out button */}
                <button
                  id="sign-out-btn"
                  role="menuitem"
                  onClick={handleSignOut}
                  className="w-full flex items-center gap-3 px-4 py-3 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                >
                  <LogOut size={16} />
                  Sign Out
                </button>
              </div>
            )}
          </div>
        </div>
      </nav>

      {showNotifications && (
        <NotificationPanel
          onClose={() => setShowNotifications(false)}
          notifications={notifications}
          loading={loadingNotifications}
          onMarkRead={handleMarkRead}
          onDelete={handleDeleteNotification}
          onToggleImportant={handleToggleImportant}
          onMarkAllRead={handleMarkAllRead}
        />
      )}

      {calLabId && (
        <CalendarOverlayModal
          isOpen={showCalendar}
          onClose={() => setShowCalendar(false)}
          labId={calLabId}
          role={isHost ? 'host' : 'reviewer'}
          reviewerId={isHost ? undefined : (currentUserId ?? undefined)}
        />
      )}
    </>
  );
}
