import { useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { Button, ErrorNote, Field } from "../components/ui";

function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="container-page flex justify-center py-16">
      <div className="w-full max-w-md">
        <h1 className="text-center text-3xl sm:text-4xl">{title}</h1>
        <p className="mt-2 text-center text-ink-soft">{subtitle}</p>
        <div className="card mt-8 p-6 sm:p-8">{children}</div>
      </div>
    </div>
  );
}

function safeNext(next: string | null) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
}

export function Login() {
  const { user, login } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const next = safeNext(params.get("next"));

  if (user) return <Navigate to={next} replace />;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(email, password);
      navigate(next, { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Sign in" subtitle="Use your TUP portal account.">
      <form onSubmit={onSubmit} className="space-y-5">
        <Field label="Email" htmlFor="l-email">
          <input id="l-email" type="email" className="input" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Password" htmlFor="l-pass">
          <input
            id="l-pass"
            type="password"
            className="input"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        <ErrorNote error={error} />
        <Button type="submit" loading={busy} className="w-full">
          Sign in
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-ink-soft">
        New to TUP?{" "}
        <Link to={`/register?next=${encodeURIComponent(next)}`} className="link">
          Create an account
        </Link>
      </p>
    </AuthShell>
  );
}

export function Register() {
  const { user, register } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [form, setForm] = useState({ first_name: "", last_name: "", email: "", phone: "", password: "" });
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const next = params.get("next") ? safeNext(params.get("next")) : "/enroll";

  if (user) return <Navigate to={next} replace />;
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await register(form);
      navigate(next, { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Create your account" subtitle="One account for enrollment, your dashboard and the help desk.">
      <form onSubmit={onSubmit} className="space-y-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="First name" htmlFor="r-first">
            <input id="r-first" className="input" required autoComplete="given-name" value={form.first_name} onChange={set("first_name")} />
          </Field>
          <Field label="Last name" htmlFor="r-last">
            <input id="r-last" className="input" required autoComplete="family-name" value={form.last_name} onChange={set("last_name")} />
          </Field>
        </div>
        <Field label="Email" htmlFor="r-email" hint="We'll send enrollment updates here.">
          <input id="r-email" type="email" className="input" required autoComplete="email" value={form.email} onChange={set("email")} />
        </Field>
        <Field label="Mobile number" htmlFor="r-phone">
          <input id="r-phone" type="tel" className="input" autoComplete="tel" placeholder="09XX XXX XXXX" value={form.phone} onChange={set("phone")} />
        </Field>
        <Field label="Password" htmlFor="r-pass" hint="At least 8 characters; avoid common passwords.">
          <input
            id="r-pass"
            type="password"
            className="input"
            required
            minLength={8}
            autoComplete="new-password"
            value={form.password}
            onChange={set("password")}
          />
        </Field>
        <ErrorNote error={error} />
        <Button type="submit" loading={busy} className="w-full">
          Create account
        </Button>
        <p className="text-xs text-ink-mute">
          By creating an account you agree to the processing of your personal data for enrollment under the Data Privacy Act of 2012.
        </p>
      </form>
      <p className="mt-6 text-center text-sm text-ink-soft">
        Already have an account?{" "}
        <Link to="/login" className="link">
          Sign in
        </Link>
      </p>
    </AuthShell>
  );
}
