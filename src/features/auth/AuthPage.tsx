import { useState } from "react";
import type { FormEvent } from "react";
import { Activity as ActivityIcon, ArrowRight, CircleHelp, Clock3, KeyRound, Smartphone, UserRound } from "lucide-react";
import { supabase } from "../../lib/supabase";

type View = "register" | "login" | "forgot";
type LoginMethod = "email" | "phone";

const toE164 = (raw: string) => `+91${raw.replace(/\D/g, "").replace(/^0+/, "")}`;
const phoneDigits = (raw: string) => raw.replace(/\D/g, "").replace(/^0+/, "");

export function AuthPage({ configured }: { configured: boolean }) {
  const [view, setView] = useState<View>("register");
  const [loginMethod, setLoginMethod] = useState<LoginMethod>("phone");

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function reset() {
    setError(""); setNotice("");
  }
  function goTo(next: View) { setView(next); reset(); }

  function requireSupabase(): boolean {
    if (supabase) return true;
    setError("Add your Supabase URL and publishable key to .env.local, then restart the app.");
    return false;
  }

  async function register(event: FormEvent) {
    event.preventDefault();
    if (!requireSupabase()) return;
    if (!username.trim()) { setError("Enter a username for your profile."); return; }
    if (phoneDigits(phone).length !== 10) { setError("Enter a valid 10-digit Indian mobile number."); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await supabase!.auth.signUp({
        email,
        password,
        options: { data: { username: username.trim(), phone: toE164(phone) } },
      });
      if (result.error) throw result.error;
      if (!result.data.session) {
        setNotice("Account created — check your email to confirm, then sign in.");
        return;
      }
      // Store the mobile number on the profile right away (used for mobile+password login)
      const { error: profileError } = await supabase!.from("profiles").upsert(
        { id: result.data.user!.id, username: username.trim(), phone: toE164(phone) },
        { onConflict: "id" },
      );
      if (profileError) throw profileError;
      setView("login");
      setLoginMethod("phone");
      setPhone("");
      setNotice(`Registration complete. Sign in with your mobile number ${toE164(phone)} and password.`);
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : "Could not create account.");
    } finally { setBusy(false); }
  }

  async function lookupEmailByPhone(): Promise<string | null> {
    const { data, error: rpcError } = await supabase!.rpc("email_for_phone", { p_phone: phone });
    if (rpcError) throw rpcError;
    return typeof data === "string" && data ? data : null;
  }

  async function loginEmail(event: FormEvent) {
    event.preventDefault();
    if (!requireSupabase()) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await supabase!.auth.signInWithPassword({ email, password });
      if (result.error) throw result.error;
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : "Could not sign in.");
    } finally { setBusy(false); }
  }

  async function loginPhone(event: FormEvent) {
    event.preventDefault();
    if (!requireSupabase()) return;
    if (phoneDigits(phone).length !== 10) { setError("Enter a valid 10-digit Indian mobile number."); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const accountEmail = await lookupEmailByPhone();
      if (!accountEmail) throw new Error("No account found with this mobile number.");
      const result = await supabase!.auth.signInWithPassword({ email: accountEmail, password });
      if (result.error) throw result.error;
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : "Could not sign in.");
    } finally { setBusy(false); }
  }

  async function forgotPassword(event: FormEvent) {
    event.preventDefault();
    if (!requireSupabase()) return;
    if (phoneDigits(phone).length !== 10) { setError("Enter a valid 10-digit Indian mobile number."); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const accountEmail = await lookupEmailByPhone();
      if (!accountEmail) throw new Error("No account found with this mobile number.");
      const result = await supabase!.auth.resetPasswordForEmail(accountEmail);
      if (result.error) throw result.error;
      setNotice("Password reset link sent to your registered email address.");
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : "Could not send reset link.");
    } finally { setBusy(false); }
  }

  const title = view === "register" ? "Start with a little progress."
    : view === "forgot" ? "Reset your password."
    : "Welcome back.";

  const intro = view === "register"
    ? "Create an account with your details — sign in afterwards with your mobile number and password."
    : view === "forgot"
      ? "Enter your registered mobile number and we'll email you a reset link."
      : "Sign in to pick up where you left off.";

  return <main className="auth-screen">
    <a className="brand auth-brand" href="#" onClick={(event) => event.preventDefault()}>
      <span className="brand-mark"><ActivityIcon size={21} strokeWidth={2.8} /></span>
      <span>form<span className="brand-light">&fuel</span></span>
    </a>
    <section className="auth-card">
      <div className="auth-icon">{view === "login" && loginMethod === "email" ? <UserRound size={21} /> : <Smartphone size={21} />}</div>
      <div className="section-kicker">YOUR DAILY RESET</div>
      <h1>{title}</h1>
      <p className="auth-intro">{intro}</p>

      {view === "register" ? (
        <form className="auth-form" onSubmit={register}>
          <label className="form-label">Username<input type="text" required minLength={2} maxLength={50} autoComplete="nickname" value={username} onChange={(event) => setUsername(event.target.value)} placeholder="How should we address you?" /></label>
          <label className="form-label">Email address<input type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" /></label>
          <label className="form-label">Password<input type="password" minLength={6} required autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 6 characters" /></label>
          <label className="form-label">Mobile number<input type="tel" inputMode="tel" required autoComplete="tel-national" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="98765 43210" /></label>
          {error && <div className="form-error" role="alert">{error}</div>}
          {!configured && <div className="retention-hint"><CircleHelp size={14} /> Supabase isn’t configured yet. Add your project URL and publishable key to .env.local.</div>}
          <button type="submit" className="button button-dark auth-submit" disabled={busy}>{busy ? "Creating account..." : "Create account"} <ArrowRight size={15} /></button>
        </form>
      ) : view === "forgot" ? (
        <form className="auth-form" onSubmit={forgotPassword}>
          <label className="form-label">Registered mobile number<input type="tel" inputMode="tel" autoFocus required autoComplete="tel-national" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="98765 43210" /></label>
          {error && <div className="form-error" role="alert">{error}</div>}
          {notice && <div className="auth-notice" role="status">{notice}</div>}
          <button type="submit" className="button button-dark auth-submit" disabled={busy}>{busy ? "Sending..." : "Send reset link"} <ArrowRight size={15} /></button>
        </form>
      ) : loginMethod === "email" ? (
        <form className="auth-form" onSubmit={loginEmail}>
          <label className="form-label">Email address<input type="email" autoFocus required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" /></label>
          <label className="form-label">Password<input type="password" minLength={6} required autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Your password" /></label>
          {error && <div className="form-error" role="alert">{error}</div>}
          {notice && <div className="auth-notice" role="status">{notice}</div>}
          {!configured && <div className="retention-hint"><CircleHelp size={14} /> Supabase isn’t configured yet. Add your project URL and publishable key to .env.local.</div>}
          <button type="submit" className="button button-dark auth-submit" disabled={busy}>{busy ? "Please wait..." : "Sign in"} <ArrowRight size={15} /></button>
          <button type="button" className="text-button" onClick={() => goTo("forgot")}><KeyRound size={13} /> Forgot password?</button>
        </form>
      ) : (
        <form className="auth-form" onSubmit={loginPhone}>
          <label className="form-label">Mobile number<input type="tel" inputMode="tel" autoFocus required autoComplete="tel-national" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="98765 43210" /></label>
          <label className="form-label">Password<input type="password" minLength={6} required autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Your password" /></label>
          {error && <div className="form-error" role="alert">{error}</div>}
          {notice && <div className="auth-notice" role="status">{notice}</div>}
          <button type="submit" className="button button-dark auth-submit" disabled={busy}>{busy ? "Please wait..." : "Sign in"} <ArrowRight size={15} /></button>
          <button type="button" className="text-button" onClick={() => goTo("forgot")}><KeyRound size={13} /> Forgot password?</button>
        </form>
      )}

      {view !== "forgot" && <div className="auth-switch">
        {view === "login" && <>
          <span>{loginMethod === "phone" ? "Prefer email?" : "Prefer mobile?"}</span>
          <button type="button" className="text-button" onClick={() => { setLoginMethod(loginMethod === "phone" ? "email" : "phone"); reset(); }}>{loginMethod === "phone" ? "Sign in with email" : "Sign in with mobile"}</button>
        </>}
        {view === "register" && <>
          <span>Already have an account?</span>
          <button type="button" className="text-button" onClick={() => goTo("login")}>Sign in</button>
        </>}
      </div>}
      {view === "forgot" && <div className="auth-switch">
        <span>Remembered it?</span>
        <button type="button" className="text-button" onClick={() => goTo("login")}>Back to sign in</button>
      </div>}
      <div className="auth-admin-link">Dietitian admin? <a href="/admin">Sign in or apply separately</a></div>
      <div className="auth-retention"><Clock3 size={14} /> Your meal logs and photos are automatically deleted after 3 days.</div>
    </section>
    <p className="auth-footer">A little consistency goes a long way.</p>
  </main>;
}
