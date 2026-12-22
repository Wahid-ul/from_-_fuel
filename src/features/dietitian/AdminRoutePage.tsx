import { useState, useEffect } from "react";
import type { FormEvent } from "react";
import { Activity as ActivityIcon, ArrowRight, Check, Clock3, LogOut, ShieldCheck, X } from "lucide-react";
import { DietitianPortalPage } from "./DietitianPortalPage";
import { supabase } from "../../lib/supabase";
import type { DietitianApplication, DietitianApplicationRow, Goals, PortalRole, SharedClient } from "../../types";

export function AdminRoutePage({ roles, application, applications, clients, portalLoading, portalError, adminLoading, adminError, onRequestAccess, onDecide, onSaveGoals, onReview, onOwnerClaimed, onSignOut, toast, onDismissToast }: {
  roles: PortalRole[];
  application: DietitianApplication | null;
  applications: DietitianApplicationRow[];
  clients: SharedClient[];
  portalLoading: boolean;
  portalError: string;
  adminLoading: boolean;
  adminError: string;
  onRequestAccess: (fullName: string, credential: string) => Promise<boolean>;
  onDecide: (userId: string, approve: boolean) => Promise<boolean>;
  onSaveGoals: (userId: string, goals: Goals) => Promise<boolean>;
  onReview: (userId: string, reviewDate: string, approve: boolean, remark: string) => Promise<boolean>;
  onOwnerClaimed: () => void;
  onSignOut: () => void;
  toast: string;
  onDismissToast: () => void;
}) {
  const hasAdminRole = roles.includes("owner") || roles.includes("dietitian");
  const [ownerSetupAvailable, setOwnerSetupAvailable] = useState(false);
  const [claimingOwner, setClaimingOwner] = useState(false);
  const [claimError, setClaimError] = useState("");

  useEffect(() => {
    if (!supabase || hasAdminRole) return;
    let active = true;
    void supabase.rpc("owner_setup_available").then(({ data, error }) => {
      if (active && !error && data === true) setOwnerSetupAvailable(true);
    });
    return () => { active = false; };
  }, [hasAdminRole]);

  async function claimOwner() {
    if (!supabase) return;
    setClaimingOwner(true);
    setClaimError("");
    try {
      const { error } = await supabase.rpc("claim_first_owner");
      if (error) throw new Error(error.message);
      setOwnerSetupAvailable(false);
      onOwnerClaimed();
    } catch (error) {
      setClaimError(error instanceof Error ? error.message : "Could not activate owner access.");
    } finally {
      setClaimingOwner(false);
    }
  }
  return <main className="admin-route-screen">
    <header className="admin-route-header">
      <a className="brand" href="/">
        <span className="brand-mark"><ActivityIcon size={21} strokeWidth={2.8} /></span>
        <span>form<span className="brand-light">&fuel</span></span>
      </a>
      <div className="admin-route-actions">
        <a className="button button-outline" href="/">User app</a>
        <button className="button button-outline" onClick={() => void onSignOut()}><LogOut size={14} /> Sign out</button>
      </div>
    </header>
    <div className="admin-route-content">
      {!portalLoading && !portalError && !hasAdminRole && ownerSetupAvailable && <section className="card admin-owner-setup">
        <div className="auth-icon"><ShieldCheck size={21} /></div>
        <div className="section-kicker">FIRST-TIME SETUP</div>
        <h1>No owner account exists yet</h1>
        <p>This is the first dietitian portal setup. Claim owner access for this account to review and approve dietitian applications — including your own pending application below.</p>
        {claimError && <div className="form-error" role="alert">{claimError}</div>}
        <button type="button" className="button button-dark auth-submit" disabled={claimingOwner} onClick={() => void claimOwner()}>
          {claimingOwner ? "Activating..." : "Make this account the owner"} <ArrowRight size={15} />
        </button>
      </section>}
      {portalLoading ? <div className="card portal-empty">Checking admin access...</div>
        : portalError ? <div className="form-error" role="alert">Could not verify admin access: {portalError}. If the portal tables are missing, run the dietitian portal migration in Supabase.</div>
          : hasAdminRole ? <DietitianPortalPage
            roles={roles}
            applications={applications}
            clients={clients}
            loading={adminLoading}
            error={adminError}
            onDecide={onDecide}
            onSaveGoals={onSaveGoals}
            onReview={onReview}
          />
            : application?.application_status === "pending" ? <section className="card admin-application-status">
              <div className="auth-icon"><Clock3 size={21} /></div>
              <div className="section-kicker">APPLICATION STATUS</div>
              <h1>Awaiting owner review</h1>
              <p>Your dietitian application is pending. Admin tools remain unavailable until an owner reviews and approves your professional details.</p>
              <a className="button button-outline" href="/">Go to the user app</a>
            </section>
              : application?.application_status === "approved" ? <section className="card admin-application-status">
                <div className="auth-icon"><ShieldCheck size={21} /></div>
                <div className="section-kicker">APPLICATION STATUS</div>
                <h1>Approved access not detected</h1>
                <p>Your application is approved, but this session does not have the dietitian role. Sign out and sign back in, or contact the owner.</p>
              </section>
                : <AdminApplicationForm wasRejected={application?.application_status === "rejected"} onSubmitApplication={onRequestAccess} />}
    </div>
    {toast && <div className="toast"><span className="toast-check"><Check size={14} /></span>{toast}<button aria-label="Dismiss notification" onClick={onDismissToast}><X size={15} /></button></div>}
  </main>;
}

export function AdminApplicationForm({ wasRejected, onSubmitApplication }: {
  wasRejected: boolean;
  onSubmitApplication: (fullName: string, credential: string) => Promise<boolean>;
}) {
  const [fullName, setFullName] = useState("");
  const [credential, setCredential] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (!await onSubmitApplication(fullName, credential)) {
        setError("The application could not be submitted. Review the error notification and try again.");
      }
    } finally {
      setBusy(false);
    }
  }

  return <section className="auth-card admin-application-card">
    <div className="auth-icon"><ShieldCheck size={21} /></div>
    <div className="section-kicker">DIETITIAN REGISTRATION</div>
    <h1>{wasRejected ? "Resubmit your application." : "Apply for dietitian access."}</h1>
    <p className="auth-intro">Admin access requires owner approval. Your application does not grant access to users or their health data.</p>
    <form className="auth-form" onSubmit={(event) => void submit(event)}>
      <label className="form-label">Full name<input type="text" required minLength={2} maxLength={100} value={fullName} onChange={(event) => setFullName(event.target.value)} /></label>
      <label className="form-label">Professional credential or registration detail<textarea required minLength={2} maxLength={300} rows={3} value={credential} onChange={(event) => setCredential(event.target.value)} /></label>
      {error && <div className="form-error" role="alert">{error}</div>}
      <button type="submit" className="button button-dark auth-submit" disabled={busy}>{busy ? "Submitting..." : "Submit for owner review"} <ArrowRight size={15} /></button>
    </form>
  </section>;
}
