import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate } from 'react-router';
import { LogoMark } from '@/components/logo';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { keys } from '@/lib/queries';

function AuthLayout({ title, children, footer }: { title: string; children: React.ReactNode; footer: React.ReactNode }) {
  return (
    <main className="flex min-h-full flex-col items-center justify-center bg-bg px-5 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex items-center gap-3">
          <LogoMark size={44} />
          <span className="text-2xl font-semibold tracking-tight">Kola</span>
        </div>
        <h1 className="mb-6 text-xl font-semibold">{title}</h1>
        {children}
        <p className="mt-6 text-sm text-fg-2">{footer}</p>
      </div>
    </main>
  );
}

function useAuthSubmit<T>(fn: (body: T) => Promise<unknown>) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/conversations';
  return useMutation({
    mutationFn: fn,
    onSuccess: (session) => {
      qc.setQueryData(keys.me, session);
      navigate(from, { replace: true });
    },
  });
}

export function LoginPage() {
  const m = useAuthSubmit(api.login);
  return (
    <AuthLayout
      title="Connexion"
      footer={
        <>
          Pas encore de compte ?{' '}
          <Link className="font-medium text-accent underline-offset-4 hover:underline" to="/inscription">
            Créer mon entreprise
          </Link>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          m.mutate({ email: String(f.get('email')), password: String(f.get('password')) });
        }}
      >
        <Field label="Email">
          <Input name="email" type="email" autoComplete="email" required autoFocus />
        </Field>
        <Field label="Mot de passe">
          <Input name="password" type="password" autoComplete="current-password" required />
        </Field>
        {m.error && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-400">
            {m.error.message}
          </p>
        )}
        <Button className="w-full" size="lg" disabled={m.isPending}>
          Se connecter
        </Button>
      </form>
    </AuthLayout>
  );
}

export function SignupPage() {
  const m = useAuthSubmit(api.signup);
  return (
    <AuthLayout
      title="Créer mon entreprise"
      footer={
        <>
          Déjà un compte ?{' '}
          <Link className="font-medium text-accent underline-offset-4 hover:underline" to="/connexion">
            Se connecter
          </Link>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          m.mutate({
            organizationName: String(f.get('organizationName')),
            name: String(f.get('name')),
            email: String(f.get('email')),
            password: String(f.get('password')),
          });
        }}
      >
        <Field label="Nom de l’entreprise">
          <Input name="organizationName" required autoFocus />
        </Field>
        <Field label="Votre prénom">
          <Input name="name" autoComplete="given-name" required />
        </Field>
        <Field label="Email">
          <Input name="email" type="email" autoComplete="email" required />
        </Field>
        <Field label="Mot de passe" hint="8 caractères au moins">
          <Input name="password" type="password" autoComplete="new-password" minLength={8} required />
        </Field>
        {m.error && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-400">
            {m.error.message}
          </p>
        )}
        <Button className="w-full" size="lg" disabled={m.isPending}>
          Créer mon compte
        </Button>
      </form>
    </AuthLayout>
  );
}
