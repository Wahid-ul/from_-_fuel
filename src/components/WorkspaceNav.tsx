import { Bell, Dumbbell, Footprints, Home, Salad, UserRound, Users } from "lucide-react";
import { NavButton } from "./ui";
import type { ExperienceMode, PortalRole, Tab } from "../types";

export function WorkspaceNav({ tab, experienceMode, portalRoles, iconSize, onNavigate }: {
  tab: Tab;
  experienceMode: ExperienceMode;
  portalRoles: PortalRole[];
  iconSize: number;
  onNavigate: (tab: Tab) => void;
}) {
  return (
    <>
      <NavButton active={tab === "overview"} onClick={() => onNavigate("overview")} icon={<Home size={iconSize} />} label="Overview" />
      <NavButton active={tab === "nutrition"} onClick={() => onNavigate("nutrition")} icon={<Salad size={iconSize} />} label="Nutrition" />
      <NavButton active={tab === "training"} onClick={() => onNavigate("training")} icon={experienceMode === "training" ? <Dumbbell size={iconSize} /> : <Footprints size={iconSize} />} label={experienceMode === "training" ? "Training plan" : "Everyday movement"} />
      <NavButton active={tab === "profile"} onClick={() => onNavigate("profile")} icon={<UserRound size={iconSize} />} label="Profile & progress" />
      <NavButton active={tab === "notifications"} onClick={() => onNavigate("notifications")} icon={<Bell size={iconSize} />} label="Notifications" />
      {(portalRoles.includes("owner") || portalRoles.includes("dietitian")) && <NavButton active={tab === "dietitian"} onClick={() => onNavigate("dietitian")} icon={<Users size={iconSize} />} label="Dietitian admin" />}
    </>
  );
}
