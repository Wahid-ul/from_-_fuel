import { ArrowRight, CircleHelp, LogOut, Sparkles } from "lucide-react";
import { Brand } from "./ui";
import { WorkspaceNav } from "./WorkspaceNav";
import { avatarInitial } from "../lib/utils";
import type { ActivityMode, ExperienceMode, PortalRole, Tab } from "../types";

export function AppSidebar({ tab, experienceMode, activityMode, portalRoles, userName, onNavigate, onSignOut, onShowPrivacy }: {
  tab: Tab;
  experienceMode: ExperienceMode;
  activityMode: ActivityMode;
  portalRoles: PortalRole[];
  userName: string;
  onNavigate: (tab: Tab) => void;
  onSignOut: () => void;
  onShowPrivacy: () => void;
}) {
  return (
    <aside className="sidebar">
      <Brand />
      <div className="sidebar-label">WORKSPACE</div>
      <nav className="main-nav" aria-label="Main navigation">
        <WorkspaceNav tab={tab} experienceMode={experienceMode} portalRoles={portalRoles} iconSize={18} onNavigate={onNavigate} />
      </nav>
      <div className="sidebar-spacer" />
      <div className="sidebar-coach">
        <div className="coach-spark"><Sparkles size={16} /></div>
        <h3>{experienceMode === "training" ? "Your training coach" : "Everyday activity"}</h3>
        <p>{experienceMode === "training" ? (activityMode === "gym" ? "Fuel your training and keep your nutrition goals in focus." : "Recovery is part of training. Keep your nutrition steady.") : "Log walks, cycling, chores, and other movement to estimate daily calories used."}</p>
        <button className="coach-link" onClick={() => onNavigate("training")}>{experienceMode === "training" ? (activityMode === "gym" ? "View today's plan" : "View recovery plan") : "View everyday movement"} <ArrowRight size={14} /></button>
        <div className="coach-orb orb-one" /><div className="coach-orb orb-two" />
      </div>
      <button className="sidebar-link" onClick={onShowPrivacy}>
        <CircleHelp size={17} /> Help & privacy
      </button>
      <div className="sidebar-user">
        <div className="avatar">{avatarInitial(userName)}</div>
        <div className="user-copy"><strong>{userName}</strong><span>Your account</span></div>
        <button className="icon-button user-action" aria-label="Sign out" onClick={onSignOut}><LogOut size={16} /></button>
      </div>
    </aside>
  );
}
