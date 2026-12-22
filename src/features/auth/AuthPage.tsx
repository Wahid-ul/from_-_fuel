import { useState } from "react";
import type { FormEvent } from "react";
import { Activity as ActivityIcon, ArrowRight, CircleHelp, Clock3, UserRound } from "lucide-react";
import { supabase } from "../../lib/supabase";

export function AuthPage({ configured }: { configured: boolean }) {
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signUp, setSignUp] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!supabase) {
      setError("Add your Supabase URL and publishable key to .env.local, then restart the app.");
      return;
    }
    if (signUp && !username.trim()) {
      setError("Enter a username for your profile.");
      return;
    }
    setBusy(true); setError(""); setNotice("");
    try {
      const result = signUp
        ? await supabase.auth.signUp({
          email,
          password,
          options: { data: { username: username.trim() } },
        })
        : await supabase.auth.signInWithPassword({ email, password });
      if (result.error) throw result.error;
      if (signUp && !result.data.session) {
        setNotice("Account created. Check your email to confirm your address, then sign in.");
      }
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : "Could not authenticate.");
    } finally { setBusy(false); }
  }
  return <main className="auth-screen">
    <a className="brand auth-brand" href="#" onClick={(event) => event.preventDefault()}>
      <span className="brand-mark"><ActivityIcon size={21} strokeWidth={2.8} /></span>
      <span>form<span className="brand-light">&fuel</span></span>
    </a>
    <section className="auth-card">
      <div className="auth-icon"><UserRound size={21} /></div>
      <div className="section-kicker">YOUR DAILY RESET</div>
      <h1>{signUp ? "Start with a little progress." : "Welcome back."}</h1>
      <p className="auth-intro">{signUp
        ? "Create an account to track meals, build healthy habits, and keep your plan in sync."
        : "Sign in to pick up where you left off."}</p>
      <form className="auth-form" onSubmit={submit}>
        {signUp && <label className="form-label">Username<input type="text" required minLength={2} maxLength={50} autoComplete="nickname" value={username} onChange={(event) => setUsername(event.target.value)} placeholder="How should we address you?" /></label>}
        <label className="form-label">Email address<input type="email" autoFocus required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" /></label>
        <label className="form-label">Password<input type="password" minLength={6} required autoComplete={signUp ? "new-password" : "current-password"} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 6 characters" /></label>
        {error && <div className="form-error" role="alert">{error}</div>}
        {notice && <div className="auth-notice" role="status">{notice}</div>}
        {!configured && <div className="retention-hint"><CircleHelp size={14} /> Supabase isn’t configured yet. Add your project URL and publishable key to .env.local.</div>}
        <button type="submit" className="button button-dark auth-submit" disabled={busy}>{busy ? "Please wait..." : signUp ? "Create account" : "Sign in"} <ArrowRight size={15} /></button>
      </form>
      <div className="auth-switch">
        <span>{signUp ? "Already have an account?" : "New to Form & Fuel?"}</span>
        <button type="button" className="text-button" onClick={() => { setSignUp(!signUp); setError(""); setNotice(""); }}>{signUp ? "Sign in" : "Create account"}</button>
      </div>
      <div className="auth-admin-link">Dietitian admin? <a href="/admin">Sign in or apply separately</a></div>
      <div className="auth-retention"><Clock3 size={14} /> Your meal logs and photos are automatically deleted after 3 days.</div>
    </section>
    <p className="auth-footer">A little consistency goes a long way.</p>
  </main>;
}
