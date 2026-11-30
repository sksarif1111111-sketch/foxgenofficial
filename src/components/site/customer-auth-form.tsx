import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { useCustomerSession } from "@/components/site/customer-session";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { customerSignupMetadata, validSignupCode } from "@/lib/customer-auth.policy";
import { Eye, EyeSlash, EnvelopeSimple, LockKey, ArrowRight, ShieldCheck } from "@phosphor-icons/react/dist/ssr";
import { BRAND } from "@/lib/brand";

function GoogleMark() {
  return <svg aria-hidden="true" className="size-[18px] shrink-0" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>;
}

export function CustomerAuthForm({ redirect, onComplete }: { redirect: string; onComplete: () => Promise<void> }) {
  const { user, refresh } = useCustomerSession();
  const [mode, setMode] = useState<"login" | "signup" | "otp" | "forgot">("login");
  const [firstName, setFirstName] = useState("");
  const [middleName, setMiddleName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(0);
  const finishing = useRef(false);
  const finish = useCallback(async () => {
    if (finishing.current) return;
    finishing.current = true;
    try { await onComplete(); } catch { finishing.current = false; setError("Could not open your account. Please try again."); }
  }, [onComplete]);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, []);
  useEffect(() => { if (user?.email_confirmed_at) void finish(); }, [user, finish]);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const hash = new URLSearchParams(window.location.hash.slice(1));
    if (params.get("error") || hash.get("error")) setError("Sign-in could not be completed. Please try again.");
    const tokenHash = params.get("token_hash");
    if (tokenHash && params.get("type") === "signup") {
      void supabase.auth.verifyOtp({ token_hash: tokenHash, type: "signup" }).then(async result => {
        if (result.error) setError("This verification link is invalid or expired."); else await refresh();
        window.history.replaceState(null, "", `/login?redirect=${encodeURIComponent(redirect)}`);
      });
    }
  }, [redirect]);
  const complete = async () => { await refresh(); await finish(); };
  const switchMode = (next: typeof mode) => { setMode(next); setError(""); setNotice(""); setPassword(""); setShow(false); setOtp(""); };
  const work = async (fn: () => Promise<void>) => { setBusy(true); setError(""); setNotice(""); try { await fn(); } catch { setError("This request could not be completed. Please try again."); } finally { setBusy(false); } };
  const social = () => void work(async () => {
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: `${window.location.origin}/login?redirect=${encodeURIComponent(redirect)}`,
      extraParams: { prompt: "select_account" },
    });
    if (result.error) { setError("Google sign-in could not be completed. Please try again."); return; }
    if (!result.redirected) await complete();
  });
  const submit = (event: FormEvent) => { event.preventDefault(); void work(async () => {
    const address = email.trim().toLowerCase();
    if (mode === "otp") {
      if (!validSignupCode(otp)) { setError("Enter the complete code from your email."); return; }
      const result = await supabase.auth.verifyOtp({ email: address, token: otp, type: "signup" });
      if (result.error) { setError("That code is invalid or expired. Try again or request a new code."); return; }
      await complete(); return;
    }
    if (mode === "forgot") {
      const result = await supabase.auth.resetPasswordForEmail(address, { redirectTo: `${window.location.origin}/reset-password` });
      if (result.error) { setError("Could not send the reset email. Please try again later."); return; }
      setNotice("If this email has an account, a password reset link is on its way. Check your inbox and spam folder."); return;
    }
    if (mode === "signup") {
      if (!firstName.trim()) { setError("Enter your first name."); return; }
      const result = await supabase.auth.signUp({ email: address, password, options: {
        emailRedirectTo: window.location.origin,
        data: customerSignupMetadata(firstName, middleName),
      } });
      if (result.error) { setError(result.error.status === 429 ? "Please wait before requesting another email." : "Could not create the account. Check your email and password, then try again."); return; }
      setPassword(""); setShow(false); setMode("otp"); setResendAt(Date.now() + 60000); setNow(Date.now());
      setNotice("Check your email for a code or confirmation link. Confirm your email to finish creating your account."); return;
    }
    const result = await supabase.auth.signInWithPassword({ email: address, password });
    if (result.error) { setError(/confirm/i.test(result.error.message) ? "Verify your email before signing in. Create account again to request verification." : "Email or password is incorrect."); return; }
    await complete();
  }); };
  const heading = mode === "signup" ? "A little hello, a new account" : mode === "otp" ? "Check your inbox" : mode === "forgot" ? "Forgot your password?" : "Lovely to see you again";
  return <div className="customer-auth-form">
    <div className="mb-4 flex items-center gap-3 pr-6"><img src={BRAND.mark} alt="" width={40} height={40} className="brand-logo size-10 rounded-lg object-cover"/><div><p className="title-4 font-bold">{BRAND.name}</p><p className="caption-3 text-muted-foreground">Your store, your account</p></div></div>
    <DialogTitle className="heading-6 text-foreground">{heading}</DialogTitle>
    <DialogDescription className="body-6 mb-4 mt-2 break-words">{mode === "otp" ? email : mode === "signup" ? "Make yourself at home." : mode === "forgot" ? "We’ll send you a secure reset link." : "Pick up where you left off."}</DialogDescription>
    {(mode === "login" || mode === "signup") && <>
      <div className="mb-4 grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
        <Button variant={mode === "login" ? "outline" : "ghost"} type="button" aria-pressed={mode === "login"} className="button-sm h-9" disabled={busy} onClick={() => switchMode("login")}>Sign in</Button>
        <Button variant={mode === "signup" ? "outline" : "ghost"} type="button" aria-pressed={mode === "signup"} className="button-sm h-9" disabled={busy} onClick={() => switchMode("signup")}>Create account</Button>
      </div>
      <Button type="button" className="google-login w-full justify-center gap-[10px] px-3" disabled={busy} onClick={social}><GoogleMark/>Continue with Google</Button>
      <div className="my-4 flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border"/>or with email<span className="h-px flex-1 bg-border"/></div>
    </>}
    <form onSubmit={submit} className="space-y-3">
      {mode === "signup" && <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2"><Label htmlFor="signup-first-name">First name</Label><Input id="signup-first-name" autoComplete="given-name" maxLength={80} required value={firstName} onChange={e => setFirstName(e.target.value)} placeholder="First name" className="h-11 bg-card"/></div>
        <div className="space-y-2"><Label htmlFor="signup-middle-name">Middle name <span className="caption-4 text-muted-foreground">(optional)</span></Label><Input id="signup-middle-name" autoComplete="additional-name" maxLength={80} value={middleName} onChange={e => setMiddleName(e.target.value)} placeholder="Middle name" className="h-11 bg-card"/></div>
      </div>}
      {mode !== "otp" && <div className="space-y-2"><Label htmlFor="customer-email">Email address</Label><div className="relative"><EnvelopeSimple className="absolute left-3 top-3.5 text-muted-foreground" size={18}/><Input id="customer-email" type="email" autoComplete="email" maxLength={254} required value={email} onChange={e => setEmail(e.target.value)} className="h-11 bg-card pl-10" placeholder="you@example.com"/></div></div>}
      {(mode === "login" || mode === "signup") && <div className="space-y-2"><div className="flex items-center justify-between"><Label htmlFor="customer-password">Password</Label>{mode === "login" && <Button type="button" variant="link" className="caption-3 h-auto p-0" disabled={busy} onClick={() => switchMode("forgot")}>Forgot password?</Button>}</div><div className="relative"><LockKey className="absolute left-3 top-3.5 text-muted-foreground" size={18}/><Input id="customer-password" type={show ? "text" : "password"} autoComplete={mode === "signup" ? "new-password" : "current-password"} minLength={mode === "signup" ? 8 : undefined} maxLength={200} required value={password} onChange={e => setPassword(e.target.value)} className="h-11 bg-card pl-10 pr-10" placeholder={mode === "signup" ? "At least 8 characters" : "Enter your password"}/><Button type="button" variant="ghost" size="icon" className="absolute right-1 top-1 size-9" aria-label={show ? "Hide password" : "Show password"} onClick={() => setShow(!show)}>{show ? <EyeSlash size={18}/> : <Eye size={18}/>}</Button></div></div>}
      {mode === "otp" && <div className="space-y-3"><Label htmlFor="verification-code">Verification code</Label><InputOTP id="verification-code" aria-label="Verification code" inputMode="numeric" autoComplete="one-time-code" maxLength={8} pattern="[0-9]*" value={otp} onChange={setOtp} containerClassName="justify-center"><InputOTPGroup>{Array.from({ length: Math.max(6, otp.length) }, (_, i) => <InputOTPSlot key={i} index={i} className="h-11 w-9 bg-card text-lg"/>)}</InputOTPGroup></InputOTP></div>}
      {error && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
      {notice && <p role="status" className="rounded-lg bg-muted p-3 text-sm text-foreground">{notice}</p>}
      <Button type="submit" disabled={busy || (mode === "otp" && !validSignupCode(otp))} className="h-11 w-full gap-2">{busy ? "Please wait…" : mode === "signup" ? "Create account" : mode === "otp" ? "Verify email" : mode === "forgot" ? "Send reset link" : "Sign in"}<ArrowRight size={18}/></Button>
    </form>
    {(mode === "otp" || mode === "forgot") && <div className="mt-3 flex flex-wrap items-center justify-center gap-2"><Button type="button" variant="link" disabled={busy} onClick={() => switchMode("login")}>Back to sign in</Button>
      {mode === "otp" && <Button type="button" variant="link" disabled={busy || now < resendAt} onClick={() => void work(async () => {
        const r = await supabase.auth.resend({ type: "signup", email: email.trim().toLowerCase(), options: { emailRedirectTo: window.location.origin } });
        if (r.error) setError("Could not resend. Wait a moment and try again."); else { setNotice("Verification email sent. Check your inbox."); setResendAt(Date.now() + 60000); setNow(Date.now()); }
      })}>{now < resendAt ? `Resend in ${Math.ceil((resendAt - now) / 1000)}s` : "Resend code"}</Button>}
    </div>}
    <p className="caption-3 mt-4 flex items-center justify-center gap-2 text-muted-foreground"><ShieldCheck size={16}/>Secure account · Verified email</p>
    <p className="caption-4 mt-2 text-center text-muted-foreground"><Link to="/terms" className="underline">Terms</Link> · <Link to="/privacy" className="underline">Privacy</Link></p>
  </div>;
}
