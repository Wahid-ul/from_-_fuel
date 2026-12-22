import { useEffect, useRef, useState } from "react";
import { Bell, Menu, X } from "lucide-react";
import { WorkspaceNav } from "./WorkspaceNav";
import { avatarInitial } from "../lib/utils";
import type { ExperienceMode, PortalRole, Tab } from "../types";

export function AppTopbar({ tab, experienceMode, portalRoles, unreadNotificationCount, userName, onNavigate }: {
  tab: Tab;
  experienceMode: ExperienceMode;
  portalRoles: PortalRole[];
  unreadNotificationCount: number;
  userName: string;
  onNavigate: (tab: Tab) => void;
}) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const mobileWorkspaceRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!mobileNavOpen) return;
    function closeOnOutsideClick(event: PointerEvent) {
      if (event.target instanceof Node && !mobileWorkspaceRef.current?.contains(event.target)) {
        setMobileNavOpen(false);
      }
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setMobileNavOpen(false);
    }
    document.addEventListener("pointerdown", closeOnOutsideClick);
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [mobileNavOpen]);

  const navigate = (next: Tab) => {
    onNavigate(next);
    setMobileNavOpen(false);
  };

  return (
    <header className="topbar">
      <nav className="mobile-workspace-nav" aria-label="Workspace navigation" ref={mobileWorkspaceRef}>
        <div className="mobile-workspace-bar">
          <span className="mobile-workspace-label">Workspace</span>
          <button
            type="button"
            className="mobile-workspace-toggle"
            aria-label={mobileNavOpen ? "Close workspace navigation" : "Open workspace navigation"}
            aria-expanded={mobileNavOpen}
            aria-controls="mobile-workspace-items"
            onClick={() => setMobileNavOpen((open) => !open)}
          >
            {mobileNavOpen ? <X size={19} /> : <Menu size={19} />}
          </button>
        </div>
        <div id="mobile-workspace-items" className="mobile-workspace-items" hidden={!mobileNavOpen}>
          <WorkspaceNav tab={tab} experienceMode={experienceMode} portalRoles={portalRoles} iconSize={17} onNavigate={navigate} />
        </div>
      </nav>
      <div className="breadcrumb"><span>Workspace</span><span className="crumb-slash">/</span><strong>{tab === "overview" ? "Overview" : tab === "nutrition" ? "Nutrition" : tab === "profile" ? "Profile & progress" : tab === "notifications" ? "Notifications" : tab === "dietitian" ? "Dietitian admin" : experienceMode === "training" ? "Training plan" : "Everyday movement"}</strong></div>
      <div className="topbar-actions">
        <div className="today-pill"><span className="status-dot" /> {new Date().toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</div>
        <button className={`icon-button notification-button ${unreadNotificationCount ? "has-unread" : ""}`} aria-label={`Notifications${unreadNotificationCount ? `, ${unreadNotificationCount} unread` : ""}`} onClick={() => onNavigate("notifications")}><Bell size={18} />{unreadNotificationCount > 0 && <span className="notification-count">{unreadNotificationCount > 9 ? "9+" : unreadNotificationCount}</span>}</button>
        <button className="top-avatar" aria-label="Open profile and progress" title="Profile and progress" data-tour="tour-profile" onClick={() => onNavigate("profile")}>
          {avatarInitial(userName)}<i className="avatar-online" />
        </button>
      </div>
    </header>
  );
}
