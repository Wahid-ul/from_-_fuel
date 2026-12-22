import { useState } from "react";
import type { FormEvent } from "react";
import { Activity as ActivityIcon, ArrowRight, CircleHelp, ShieldCheck } from "lucide-react";
import { supabase } from "../../lib/supabase";

export function AdminAuthPage({ configured }: { configured: boolean }) {
  const [registering, setRegistering] = useState(false);
  const [fullName, setFullName] = useState("");
  const [credential, setCredential] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!supabase) {
      setError("Add your Supabase URL and publishable key to .env.local, then restart the app.");
      return;
    }
    if (registering && (!fullName.trim() || !credential.trim())) {
      setError("Enter your full name and professional credential for owner review.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = registering
        ? await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              username: fullName.trim(),
              request_dietitian: true,
              dietitian_full_name: fullName.trim(),
              dietitian_credential: credential.trim(),
            },
          },
        })
        : await supabase.auth.signInWithPassword({ email, password });
      if (result.error) throw result.error;
      if (registering && !result.data.session) {
        setNotice("Application submitted. Confirm your email; dietitian access is enabled only after owner approval.");
      }
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : "Could not authenticate.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="auth-screen admin-auth-screen">
    <a className="brand auth-brand" href="/">
      <span className="brand-mark"><ActivityIcon size={21} strokeWidth={2.8} /></span>
      <span>form<span className="brand-light">&fuel</span></span>
    </a>
    <section className="auth-card">
      <div className="auth-icon"><ShieldCheck size={21} /></div>
      <div className="section-kicker">DIETITIAN WORKSPACE</div>
      <h1>{registering ? "Apply for dietitian access." : "Dietitian admin sign in."}</h1>
      <p className="auth-intro">{registering
        ? "Create a separate dietitian account and submit your professional details for owner review."
        : "Sign in with your approved dietitian account, or register for access."}</p>
      <form className="auth-form" onSubmit={(event) => void submit(event)}>
        {registering && <>
          <label className="form-label">Full name<input type="text" required minLength={2} maxLength={100} autoComplete="name" value={fullName} onChange={(event) => setFullName(event.target.value)} placeholder="Your professional name" /></label>
          <label className="form-label">Professional credential or registration detail<textarea required minLength={2} maxLength={300} rows={3} value={credential} onChange={(event) => setCredential(event.target.value)} placeholder="For owner verification" /></label>
        </>}
        <label className="form-label">Email address<input type="email" autoFocus required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" /></label>
        <label className="form-label">Password<input type="password" minLength={6} required autoComplete={registering ? "new-password" : "current-password"} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 6 characters" /></label>
        {error && <div className="form-error" role="alert">{error}</div>}
        {notice && <div className="auth-notice" role="status">{notice}</div>}
        {!configured && <div className="retention-hint"><CircleHelp size={14} /> Supabase isn’t configured yet. Add your project URL and publishable key to .env.local.</div>}
        <button type="submit" className="button button-dark auth-submit" disabled={busy}>{busy ? "Please wait..." : registering ? "Submit application" : "Sign in"} <ArrowRight size={15} /></button>
      </form>
      <div className="auth-switch">
        <span>{registering ? "Already registered?" : "Need dietitian access?"}</span>
        <button type="button" className="text-button" onClick={() => { setRegistering(!registering); setError(""); setNotice(""); }}>{registering ? "Sign in" : "Register"}</button>
      </div>
      <div className="auth-admin-link"><a href="/">Return to user sign in</a></div>
      <div className="auth-retention"><ShieldCheck size={14} /> Admin access requires owner approval.</div>
    </section>
  </main>;
}
