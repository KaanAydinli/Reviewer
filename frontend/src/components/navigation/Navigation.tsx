'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import {
  ListTodo,
  CalendarFold,
  MessageCircle,
  BellDot,
  Leaf,
  ChevronRight,
  User,
  Mail,
} from 'lucide-react';
import ChatPanel from '@/components/chat/ChatPanel';
import NotificationPanel from '@/components/notifications/NotificationPanel';
import { ThemeToggle } from '@/components/ThemeToggle';
import MailPanel from '../mail/MailPanel';
import { useLab } from '@/context/LabContext';
import {
  apiUrl,
  deleteNotification,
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

const CURRENT_NOTIFICATION_USER_ID = '1';

function useBreadcrumb(): { label: string; href: string } | null {
  const pathname = usePathname();
  const { role } = useLab();

  if (!pathname) return null;

  const labMatch = pathname.match(/^\/dashboard\/labs\/([^/]+)/);
  if (labMatch) {
    const labId = labMatch[1];
    return { label: 'Lab Dashboard', href: pathname };
  }

  if (pathname === '/dashboard') {
    return { label: 'My Labs', href: '/dashboard' };
  }

  if (pathname === '/dashboard/settings') {
    return { label: 'Settings', href: '/dashboard/settings' };
  }

  if (pathname.startsWith('/dashboard/lab/')) {
    return { label: 'Lab Dashboard', href: pathname };
  }

  return null;
}

export default function Navigation() {
  const { role, selectedLabId } = useLab();
  const [showChat, setShowChat] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loadingNotifications, setLoadingNotifications] = useState(true);
  const pathname = usePathname();
  const breadcrumb = useBreadcrumb();
  const calendarHref = pathname?.startsWith('/calendar') ? '/dashboard' : '/calendar';

  // Dynamic dashboard link
  const dashboardHref = role === 'host' 
    ? '/dashboard/lab/host' 
    : '/dashboard?view=selector';

  const iconBtn =
    'hover:bg-neutral-100 dark:hover:bg-neutral-800 p-2 rounded-xl transition text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white';


  const [showMail, setShowMail] = useState(false)

  const fetchNotifications = () => {
    setLoadingNotifications(true);
    fetch(apiUrl(`/notifications/${CURRENT_NOTIFICATION_USER_ID}`))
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
    fetchNotifications();
  }, []);

  useEffect(() => {
    if (showNotifications) {
      fetchNotifications();
    }
  }, [showNotifications]);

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

  return (
    <>
      <nav className="h-16 bg-white/60 dark:bg-black/40 backdrop-blur-xl border-b border-neutral-200 dark:border-neutral-800/50 px-8 flex items-center justify-between transition sticky top-0 z-50">
        {/* LEFT */}
        <div className="flex items-center gap-1">
          <Link href="/" className="flex items-center gap-2 hover:opacity-80 transition-opacity">
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center shadow-lg shadow-primary/20">
              <Leaf className="w-4 h-4 text-white" />
            </div>
            <span className="text-xl font-bold tracking-tight text-neutral-900 dark:text-white">
              Overleaf AI
            </span>
          </Link>

          {breadcrumb && (
            <>
              <ChevronRight className="w-4 h-4 text-neutral-400 dark:text-neutral-500 mx-1 flex-shrink-0" />
              <Link
                href={breadcrumb.href}
                className="text-sm text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200 transition-colors"
              >
                {breadcrumb.label}
              </Link>
            </>
          )}
        </div>

        {/* RIGHT */}
        <div className="flex items-center gap-6">
          {/* Main Dashboard / Selector — only for attendees who can switch labs */}
          {role === 'attendee' && (
            <Link 
              href="/dashboard?view=selector" 
              className={`text-sm font-semibold transition hover:text-primary ${
                pathname === '/dashboard' ? 'text-primary' : 'text-neutral-500'
              }`}
            >
              My Labs
            </Link>
          )}
          
          {/* Active Lab Link */}
          {(role === 'host' || (role === 'attendee' && selectedLabId)) && (
            <Link 
              href={role === 'host' ? '/dashboard/lab/host' : '/dashboard/lab/attendee'} 
              className={`text-sm font-semibold transition hover:text-primary ${
                pathname.startsWith('/dashboard/lab/') ? 'text-primary' : 'text-neutral-500'
              }`}
            >
              Lab Dashboard
            </Link>
          )}

          <Link href="/todo_list" className={iconBtn}>
            <ListTodo size={20} />
          </Link>

          <Link href={calendarHref} className={iconBtn}>
            <CalendarFold size={20} />
          </Link>


          {/* Mail */}
          <button
            onClick={() => {
              setShowMail(true)
              setShowChat(false)
              setShowNotifications(false)
            }}
            className="hover:bg-neutral-100 dark:hover:bg-neutral-800 p-2 rounded-xl transition"
          >
          <Mail size={20} />
          </button>

          {/* Chat */}
          <button
            onClick={() => {
              setShowChat(true);
              setShowNotifications(false);
            }}
            className={iconBtn}
          >
            <MessageCircle size={20} />
          </button>

          <button
            onClick={() => {
              setShowNotifications(true);
              setShowChat(false);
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

          <Link
            href="/dashboard/settings"
            className="w-9 h-9 rounded-full bg-neutral-200 dark:bg-neutral-800 flex items-center justify-center font-semibold text-sm text-neutral-800 dark:text-white transition hover:ring-2 hover:ring-primary/20"
          >
            <User size={20} />
          </Link>
        </div>
      </nav>

      {showChat && <ChatPanel onClose={() => setShowChat(false)} />}
      {showNotifications && (
        <NotificationPanel
          onClose={() => setShowNotifications(false)}
          notifications={notifications}
          loading={loadingNotifications}
          onMarkRead={handleMarkRead}
          onDelete={handleDeleteNotification}
          onToggleImportant={handleToggleImportant}
        />
      )}
      {showMail && <MailPanel onClose={() => setShowMail(false)} />}
    </>
  );
}
