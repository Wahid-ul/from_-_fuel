import { useState } from "react";
import { Bell, CheckCircle2, Clock3, FileText } from "lucide-react";
import type { UserNotification } from "../../types";

export function NotificationsPage({ notifications, loading, error, onMarkRead }: {
  notifications: UserNotification[];
  loading: boolean;
  error: string;
  onMarkRead: (notificationId: string) => Promise<boolean>;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const unreadCount = notifications.filter((notification) => !notification.read_at).length;

  async function markRead(id: string) {
    setBusyId(id);
    try {
      await onMarkRead(id);
    } finally {
      setBusyId(null);
    }
  }

  return <div className="portal-page">
    <div className="page-heading">
      <div><div className="eyebrow">YOUR UPDATES</div><h1>Notifications</h1><p>Dietitian feedback and nutrition goal changes shared with you.</p></div>
      {unreadCount > 0 && <span className="unread-summary">{unreadCount} unread</span>}
    </div>
    <div className="retention-hint portal-retention"><Clock3 size={14} /> Notifications are automatically removed after 3 days.</div>
    {loading && <div className="card portal-empty">Loading your notifications...</div>}
    {error && <div className="form-error" role="alert">Could not load notifications: {error}</div>}
    {!loading && !error && !notifications.length && <div className="card portal-empty"><Bell size={20} /><strong>You're all caught up.</strong><span>Dietitian reviews and goal updates will appear here.</span></div>}
    {!loading && !error && notifications.length > 0 && <div className="notification-list">
      {notifications.map((notification) => <article className={`card notification-card ${notification.read_at ? "is-read" : "is-unread"}`} key={notification.id}>
        <div className="notification-card-icon">{notification.notification_type === "dietitian_review" ? <CheckCircle2 size={17} /> : <FileText size={17} />}</div>
        <div className="notification-card-copy">
          <div className="notification-card-title"><strong>{notification.title}</strong>{!notification.read_at && <span>NEW</span>}</div>
          <p>{notification.body}</p>
          <small>{new Date(notification.created_at).toLocaleString()}</small>
        </div>
        {!notification.read_at && <button className="button button-outline" disabled={busyId === notification.id} onClick={() => void markRead(notification.id)}>{busyId === notification.id ? "Saving..." : "Mark read"}</button>}
      </article>)}
    </div>}
  </div>;
}
