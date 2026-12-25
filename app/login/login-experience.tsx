"use client";

import { useEffect, useRef, useState } from "react";
import { loginReturnPath } from "@/lib/m238-login-return";
import { dailyMotivation } from "@/lib/m238-daily-motivation";
import { ArrowRight, Check, Eye, EyeOff, LockKeyhole, ShieldCheck, UserRound } from "lucide-react";

const goToDashboard = () => window.location.replace(loginReturnPath(new URLSearchParams(window.location.search).get("next")));
type Welcome = { name: string; role: string; motivation?: { day: string; text: string } };
const demoStaff = [{ nik: "qa-01", name: "Raka", role: "Supervisor" }, { nik: "qa-02", name: "Naya", role: "Staff" }] as const;

export default function LoginExperience({ preview = false }: { preview?: boolean }) {
  const [show, setShow] = useState(false),
    nikRef = useRef<HTMLInputElement>(null),
    passwordRef = useRef<HTMLInputElement>(null),
    [loading, setLoading] = useState(false),
    [success, setSuccess] = useState(false),
    [statusText, setStatusText] = useState(""),
    [error, setError] = useState(""),
    [welcome, setWelcome] = useState<Welcome | null>(null),
    [animate, setAnimate] = useState(false);

  useEffect(() => {
    const color = "#edf1ff";
    const previousHtmlBg = document.documentElement.style.backgroundColor;
    const previousBodyBg = document.body.style.backgroundColor;
    document.documentElement.style.backgroundColor = color;
    document.body.style.backgroundColor = color;
    let theme = document.querySelector('meta[name="theme-color"]') as HTMLMetaElement | null;
    const created = !theme;
    const previousTheme = theme?.content ?? "";
    if (!theme) {
      theme = document.createElement("meta");
      theme.name = "theme-color";
      document.head.appendChild(theme);
    }
    theme.content = color;
    // One animation per browser tab; no extra wait before auth or refresh.
    if (preview) setAnimate(true);
    else try {
      if (!sessionStorage.getItem("m238-login-splash-v2")) {
        sessionStorage.setItem("m238-login-splash-v2", "1");
        setAnimate(true);
      }
    } catch {}
    return () => {
      document.documentElement.style.backgroundColor = previousHtmlBg;
      document.body.style.backgroundColor = previousBodyBg;
      if (created) theme?.remove();
      else theme.content = previousTheme;
    };
  }, [preview]);

  useEffect(() => {
    if (preview) return;
    const controller = new AbortController();
    void fetch("/api/auth/login", {
      cache: "no-store", credentials: "same-origin", signal: controller.signal,
    }).then(async response => {
      if (!response.ok) return;
      const state = await response.json();
      if (!controller.signal.aborted && state.signedIn === true) goToDashboard();
    }).catch(() => {});
    return () => controller.abort();
  }, [preview]);

  const login = async (event: React.FormEvent) => {
    event.preventDefault();
    // Safari autofill may fill the actual input without firing React change events.
    const nik = nikRef.current?.value.trim() ?? "";
    const password = passwordRef.current?.value ?? "";
    if (!nik || !password) {
      setError("NIK dan password wajib diisi.");
      return;
    }
    if (loading || success) return;
    setLoading(true);
    setSuccess(false);
    setStatusText("Signing you in…");
    setError("");
    try {
      const response = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ nik: nik.trim(), password }),
        }),
        result = await response.json().catch(() => ({ error: "Login gagal. Silakan coba lagi." }));
      if (!response.ok) throw new Error(result.error || "Login gagal.");
      setSuccess(true);
      setLoading(false);
      setStatusText("Welcome back!");
      // Only the authenticated response may supply a person's name and message.
      if (typeof result.name === "string" && result.name.trim()) {
        setWelcome({
          name: result.name.trim().split(/\s+/)[0],
          role: typeof result.role === "string" ? result.role : "Staff",
          motivation: result.motivation && typeof result.motivation.text === "string" && typeof result.motivation.day === "string"
            ? { text: result.motivation.text, day: result.motivation.day } : undefined,
        });
        window.setTimeout(goToDashboard,2400);
      } else window.setTimeout(goToDashboard,120);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Login gagal.";
      setError(/expected pattern|string did not match/i.test(message)
        ? "Login berhasil diproses, tetapi browser gagal membuka dashboard. Silakan coba lagi."
        : message);
      setLoading(false);
      setStatusText("");
    }
  };

  const demoLogin = (member: (typeof demoStaff)[number]) => {
    setWelcome({
      name: member.name, role: member.role,
      motivation: dailyMotivation(member.nik, demoStaff.map(item => item.nik)),
    });
    setSuccess(true);
  };

  const resetDemo = () => { setWelcome(null); setSuccess(false); setAnimate(false); };
  const dayLabel = welcome?.motivation?.day ? new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(welcome.motivation.day + "T00:00:00Z")) : "";

  return (
    <main className={`m238-login-light ${animate ? "m238-login-animate" : ""}`}>
      <div className="m238-login-orbits" aria-hidden="true" />
      <div className="m238-login-shell">
        {preview && <div className="m238-login-preview-label">DESIGN PREVIEW · DATA SIMULASI</div>}
        <header className="m238-login-brand">
          <img src="/brand/digimap-by-map-ink.svg" alt="Digimap by MAP" draggable={false} />
          <p>M238 · PONDOK INDAH MALL 2</p>
        </header>
        <section className="m238-login-panel">
          {welcome ? (
            <div className="m238-login-welcome" aria-live="polite">
              <span className="m238-login-success-icon"><Check aria-hidden="true" size={36} strokeWidth={3} /></span>
              <p className="m238-login-hello">Welcome back,</p>
              <h1>{welcome.name}!</h1>
              <p className="m238-login-role">{welcome.role} · M238</p>
              {welcome.motivation && (
                <aside className="m238-login-quote">
                  <span>Today’s Motivation {dayLabel && `· ${dayLabel}`}</span>
                  <p>{welcome.motivation.text}</p>
                </aside>
              )}
              <p className="m238-login-confirmed">Login berhasil {!preview && "· Membuka dashboard…"}</p>
              <button className="m238-login-continue" type="button" onClick={preview ? resetDemo : goToDashboard}>
                {preview ? "Coba akun lain" : "Lanjut sekarang"} <ArrowRight size={17} aria-hidden="true" />
              </button>
            </div>
          ) : (
            <>
              <h1>Welcome back</h1>
              <p className="m238-login-subtitle">Masuk ke dashboard tim M238.</p>
              {preview ? (
                <div className="m238-login-demo">
                  <p>Simulasi login menggunakan akun contoh. Tidak terhubung ke data toko.</p>
                  {demoStaff.map(member => (
                    <button key={member.nik} className="m238-login-submit" type="button" onClick={() => demoLogin(member)}>
                      Coba sebagai {member.name} · {member.role} <ArrowRight aria-hidden="true" size={17} />
                    </button>
                  ))}
                </div>
              ) : (
                <form method="post" onSubmit={login} className="m238-login-form">
                  <label>
                    <span>NIK / ID Team</span>
                    <span className="m238-login-field">
                      <UserRound size={20} aria-hidden="true" />
                      <input ref={nikRef} required inputMode="numeric" autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="Masukkan NIK" />
                    </span>
                  </label>
                  <label>
                    <span>Password</span>
                    <span className="m238-login-field">
                      <LockKeyhole size={20} aria-hidden="true" />
                      <input ref={passwordRef} required type={show ? "text" : "password"} autoComplete="current-password" placeholder="Masukkan password" />
                      <button type="button" onClick={() => setShow(value => !value)} aria-label={show ? "Sembunyikan password" : "Tampilkan password"}>
                        {show ? <EyeOff size={20} /> : <Eye size={20} />}
                      </button>
                    </span>
                  </label>
                  {error && <p className="m238-login-error" role="alert">{error}</p>}
                  <button type="submit" className="m238-login-submit" disabled={loading || success}>
                    {loading ? "Signing you in…" : success ? "Berhasil" : "Sign In"}
                    {success ? <Check size={18} aria-hidden="true" /> : <ArrowRight size={18} aria-hidden="true" />}
                  </button>
                  <div className="m238-login-status" aria-live="polite">{statusText}</div>
                </form>
              )}
              <p className="m238-login-secure"><ShieldCheck size={16} aria-hidden="true" /> Secure access for M238 team</p>
            </>
          )}
        </section>
        <footer className="m238-login-footer"><strong>M238 Dashboard</strong><span>Retail team · Digimap PIM 2</span></footer>
      </div>
      <style>{`
        .m238-login-light { min-height:100vh;min-height:100dvh;display:flex;align-items:center;justify-content:center;isolation:isolate;position:relative;overflow:hidden;padding:32px 20px;padding-top:max(24px,env(safe-area-inset-top));padding-bottom:max(24px,env(safe-area-inset-bottom));background:radial-gradient(ellipse at top right,#c9dbfa,transparent 52%),radial-gradient(ellipse at 0% 42%,#e7dcff,transparent 53%),radial-gradient(ellipse at 90% 100%,#d8f2ee,transparent 48%),#f5f5fd;color:#172747; }
        .m238-login-light * { box-sizing:border-box; }
        .m238-login-orbits {position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:-1;}
        .m238-login-orbits:before,.m238-login-orbits:after{content:"";position:absolute;width:80vw;height:80vw;border:2px solid rgba(255,255,255,.62);border-radius:50%;box-shadow:0 0 0 17px rgba(255,255,255,.22)}
        .m238-login-orbits:before{top:-42vw;left:-19vw}.m238-login-orbits:after{bottom:-48vw;right:-39vw}
        .m238-login-shell {width:100%;max-width:460px;position:relative;display:flex;flex-direction:column;gap:26px}
        .m238-login-brand{text-align:center;position:relative;z-index:2;transform-origin:center center}
        .m238-login-brand img{display:block;width:min(62vw,238px);height:auto;margin:0 auto;user-select:none}
        .m238-login-brand p{margin:10px 0 0;color:#50668c;font-size:11px;font-weight:800;letter-spacing:.06em}
        .m238-login-panel{border:1px solid rgba(255,255,255,.95);border-radius:29px;background:#fff;padding:26px 25px 23px;box-shadow:0 18px 50px rgba(38,57,104,.10);min-width:0}
        .m238-login-panel h1{font-size:28px;line-height:1.17;letter-spacing:-.04em;font-weight:800;margin:0;color:#172747}
        .m238-login-subtitle{color:#65758d;font-size:15px;margin:8px 0 25px}
        .m238-login-form{display:flex;flex-direction:column;gap:16px}
        .m238-login-form label>span:first-child{display:block;color:#273857;font-size:14px;font-weight:700;margin-bottom:7px}
        .m238-login-field{display:flex;align-items:center;gap:10px;min-height:52px;padding:0 13px;border:1px solid #dbe2ee;border-radius:15px;background:#f5f7fc;color:#71819e}
        .m238-login-field:focus-within{border-color:#5265eb;box-shadow:0 0 0 3px #e7ebff;}
        .m238-login-field input{background:transparent;color:#172747;font-size:16px;min-width:0;flex:1;border:none;outline:none}
        .m238-login-field input::placeholder{color:#8795aa}
        .m238-login-field button{color:#71819e;display:grid;place-items:center;border:0;background:none;width:36px;height:40px;flex-shrink:0;cursor:pointer}
        .m238-login-submit{display:flex;gap:8px;align-items:center;justify-content:center;width:100%;min-height:55px;border:0;border-radius:16px;color:white;background:linear-gradient(105deg,#2357f6,#655bef);font-size:15px;font-weight:800;cursor:pointer;box-shadow:0 8px 24px #4b63f32b}
        .m238-login-submit:disabled{opacity:.65;cursor:not-allowed}
        .m238-login-error{border:1px solid #f3c9d1;border-radius:12px;padding:12px;background:#fff4f5;color:#b42343;font-size:13px;margin:0}
        .m238-login-status{min-height:0;color:#526788;text-align:center;font-size:12px;line-height:1.2}
        .m238-login-status:empty{display:none}
        .m238-login-secure{display:flex;justify-content:center;align-items:center;gap:7px;border-top:1px solid #e5ebf4;padding-top:16px;margin:19px 0 0;color:#64748b;font-size:12px}
        .m238-login-secure svg{color:#21845f}
        .m238-login-footer{display:flex;flex-direction:column;align-items:center;gap:5px;color:#6880a0;font-size:12px;text-align:center}
        .m238-login-footer strong{color:#344d76;font-size:13px;text-transform:uppercase;letter-spacing:.04em}
        .m238-login-welcome{text-align:center;}
        .m238-login-success-icon{display:grid;place-items:center;width:76px;height:76px;border-radius:50%;background:#d9f3e8;color:#168357;margin:0 auto 18px;border:10px solid #eaf8f1}
        .m238-login-hello{font-size:18px;font-weight:700;color:#536789;margin:0 0 6px}
        .m238-login-welcome h1{font-size:40px;overflow-wrap:anywhere;}
        .m238-login-role{margin:7px 0 19px;color:#526788;font-size:15px}
        .m238-login-quote{background:#eff2ff;border-radius:19px;padding:17px 14px;margin:0 0 18px}
        .m238-login-quote span{color:#505ece;text-transform:uppercase;font-size:11px;font-weight:800;letter-spacing:.04em}
        .m238-login-quote p{font-size:16px;line-height:1.45;color:#263857;font-weight:700;margin:9px 0 0}
        .m238-login-confirmed{font-size:13px;color:#19845d;font-weight:700;margin:0 0 10px}
        .m238-login-continue{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:40px;border:0;background:transparent;color:#4254d8;font-weight:700;font-size:14px;cursor:pointer}
        .m238-login-preview-label{text-align:center;color:#50668c;font-size:11px;font-weight:800}
        .m238-login-demo{display:flex;flex-direction:column;gap:14px}
        .m238-login-demo>p{color:#64748b;font-size:14px;line-height:1.4}
        .m238-login-animate .m238-login-brand{animation:m238-brand-enter 800ms cubic-bezier(.2,.7,.25,1) both;}
        .m238-login-animate .m238-login-panel,.m238-login-animate .m238-login-footer{animation:m238-panel-enter 650ms ease-out 140ms both;}
        @keyframes m238-brand-enter{from{transform:translateY(25vh) scale(1.28)}to{transform:translateY(0) scale(1)}}
        @keyframes m238-panel-enter{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:translateY(0)}}
        @media(max-height:650px){.m238-login-light{align-items:flex-start}.m238-login-shell{gap:18px}.m238-login-panel{padding:22px}}
        @media(prefers-reduced-motion:reduce){.m238-login-animate .m238-login-brand,.m238-login-animate .m238-login-panel,.m238-login-animate .m238-login-footer{animation:none!important}}
      `}</style>
    </main>
  );
}
