import type { ReactNode } from "react";
import { Activity as ActivityIcon } from "lucide-react";

export function NavButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: ReactNode; label: string }) {
  return <button className={`nav-item ${active ? "active" : ""}`} onClick={onClick}>{icon}<span>{label}</span>{active && <span className="nav-active-mark" />}</button>;
}

export function Brand() {
  return <div className="brand" aria-label="Form & Fuel">
    <span className="brand-mark"><ActivityIcon size={21} strokeWidth={2.8} /></span>
    <span>form<span className="brand-light">&fuel</span></span>
  </div>;
}

export function AuthLoading({ message = "Checking your account..." }: { message?: string }) {
  return <main className="auth-screen auth-loading-screen">
    <div className="auth-loading"><span className="brand-mark"><ActivityIcon size={21} /></span><span>{message}</span></div>
  </main>;
}
