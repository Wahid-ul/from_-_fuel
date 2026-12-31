import { Dumbbell, Footprints, Home, Salad, UserRound } from "lucide-react";
import { NavButton } from "./ui";
import type { ExperienceMode, PortalRole, Tab } from "../types";

export function WorkspaceNav({ tab, experienceMode, iconSize, onNavigate }: {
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
    </>
  );
}
