import { useMutation, useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { CheckCircle2, Mail, MapPin, Phone } from "lucide-react";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import type { Office } from "../lib/types";
import { Button, ErrorNote, Field, PageHeader, Spinner } from "../components/ui";

export function Offices() {
  const { data, isLoading } = useQuery({ queryKey: ["offices"], queryFn: () => api<Office[]>("/api/offices/") });
  const groups = (data ?? []).reduce<Record<string, Office[]>>((acc, o) => ((acc[o.group_label] ??= []).push(o), acc), {});
  return (
    <>
      <PageHeader eyebrow="Directory" title="Offices & administration">
        Who handles what — and how to reach them.
      </PageHeader>
      <div className="container-page space-y-12 py-12">
        {isLoading && <Spinner />}
        {Object.entries(groups).map(([group, offices]) => (
          <section key={group}>
            <h2 className="text-2xl">{group}</h2>
            <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {offices.map((o) => (
                <article key={o.id} className="card p-5">
                  <p className="font-semibold">{o.name}</p>
                  {o.description && <p className="mt-1 text-sm text-ink-soft">{o.description}</p>}
                  <ul className="mt-3 space-y-1.5 text-sm text-ink-soft">
                    {o.email && (
                      <li className="flex items-center gap-2">
                        <Mail className="h-4 w-4 text-brand-700" aria-hidden />
                        <a className="link" href={`mailto:${o.email}`}>
                          {o.email}
                        </a>
                      </li>
                    )}
                    {o.phone && (
                      <li className="flex items-center gap-2">
                        <Phone className="h-4 w-4 text-brand-700" aria-hidden /> {o.phone}
                      </li>
                    )}
                    {o.location && (
                      <li className="flex items-center gap-2">
                        <MapPin className="h-4 w-4 text-brand-700" aria-hidden /> {o.location}
                      </li>
                    )}
                  </ul>
                </article>
              ))}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}

export function Contact() {
  const { user } = useAuth();
  const offices = useQuery({ queryKey: ["offices"], queryFn: () => api<Office[]>("/api/offices/") });
  const [form, setForm] = useState({
    name: user ? `${user.first_name} ${user.last_name}`.trim() : "",
    email: user?.email ?? "",
    office: "",
    subject: "",
    message: "",
  });
  const submit = useMutation({
    mutationFn: () =>
      api<{ reference_no: string }>("/api/concerns/", { method: "POST", body: { ...form, office: form.office ? Number(form.office) : null } }),
  });
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    submit.mutate();
  };

  return (
    <>
      <PageHeader eyebrow="Help desk" title="Send a concern">
        Route your question or request to the right office. You'll get a reference number you can quote in follow-ups.
      </PageHeader>
      <div className="container-page grid gap-10 py-12 lg:grid-cols-[minmax(0,1fr)_340px]">
        {submit.isSuccess ? (
          <div className="card p-8 text-center" role="status">
            <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" aria-hidden />
            <h2 className="mt-4 text-2xl">Concern received</h2>
            <p className="mt-2 text-ink-soft">Your reference number is</p>
            <p className="mt-1 font-mono text-2xl font-bold text-brand-700">{submit.data.reference_no}</p>
            <p className="mt-4 text-ink-soft">The office will reply to {form.email}.</p>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="card space-y-5 p-6 sm:p-8">
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Full name" htmlFor="c-name">
                <input id="c-name" className="input" required value={form.name} onChange={set("name")} autoComplete="name" />
              </Field>
              <Field label="Email" htmlFor="c-email">
                <input id="c-email" type="email" className="input" required value={form.email} onChange={set("email")} autoComplete="email" />
              </Field>
            </div>
            <Field label="Office" htmlFor="c-office" hint="Not sure? Leave it blank and we'll route it.">
              <select id="c-office" className="input" value={form.office} onChange={set("office")}>
                <option value="">— I'm not sure —</option>
                {offices.data
                  ?.filter((o) => o.handles_concerns)
                  .map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Subject" htmlFor="c-subject">
              <input id="c-subject" className="input" required maxLength={200} value={form.subject} onChange={set("subject")} />
            </Field>
            <Field label="Message" htmlFor="c-message">
              <textarea id="c-message" className="input min-h-[160px]" required maxLength={4000} value={form.message} onChange={set("message")} />
            </Field>
            <ErrorNote error={submit.error} />
            <Button type="submit" loading={submit.isPending}>
              Send concern
            </Button>
          </form>
        )}
        <aside className="card h-fit p-6">
          <p className="font-display text-lg font-semibold">Faster answers</p>
          <p className="mt-2 text-ink-soft">
            Most questions about enrollment, fees and requirements are answered instantly by the chat assistant (bottom-right).
          </p>
          <p className="mt-4 text-sm text-ink-mute">Please don't include passwords, bank or card details in your message.</p>
        </aside>
      </div>
    </>
  );
}
