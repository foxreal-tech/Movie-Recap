import { useState, type FormEvent } from "react";
import { useAuth } from "./AuthContext";

export default function SignInPanel() {
  const { user, configured, signIn, signUp, logOut } = useAuth();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault(); setMessage(""); setBusy(true);
    try {
      if (mode === "register") await signUp(name.trim(), email.trim(), password);
      else await signIn(email.trim(), password);
      setPassword("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to authenticate.");
    } finally { setBusy(false); }
  }

  if (!configured) return <div className="auth-status">Firebase မချိတ်ဆက်ရသေးပါ။ Firebase Web App Config ထည့်ပြီးမှ Login/Register အလုပ်လုပ်ပါမယ်။</div>;
  if (user) return <div className="account-chip"><span>{user.displayName || user.email}</span><button onClick={() => void logOut()}>Log out</button></div>;

  return <form className="auth-form" onSubmit={submit}>
    <div className="auth-tabs"><button type="button" className={mode==="login"?"chosen":""} onClick={()=>{setMode("login");setMessage("");}}>Login</button><button type="button" className={mode==="register"?"chosen":""} onClick={()=>{setMode("register");setMessage("");}}>Create account</button></div>
    {mode==="register" && <input aria-label="Name" placeholder="Your name" value={name} onChange={e=>setName(e.target.value)} required maxLength={60}/>}
    <input aria-label="Email" type="email" placeholder="Email address" value={email} onChange={e=>setEmail(e.target.value)} required/>
    <input aria-label="Password" type="password" placeholder="Password (at least 6 characters)" value={password} onChange={e=>setPassword(e.target.value)} minLength={6} required/>
    {message && <p className="auth-error" role="alert">{message}</p>}
    <button className="primary-btn auth-submit" disabled={busy}>{busy?"Please wait…":mode==="login"?"Login":"Create account"}</button>
  </form>;
}
