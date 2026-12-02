import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { authClient } from '@/lib/auth-client';

type Mode = 'entrar' | 'criar' | 'esqueci';

export default function Login() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const token = params.get('token');
  const { data: session } = authClient.useSession();

  const [mode, setMode] = useState<Mode>('entrar');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const authError = params.get('error');
  useEffect(() => {
    if (authError) toast.error('Link de redefinição inválido ou expirado');
  }, [authError]);

  if (session && !token) return <Navigate to="/dashboard" replace />;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    const { error } = token
      ? await authClient.resetPassword({ newPassword: password, token })
      : mode === 'esqueci'
        ? await authClient.requestPasswordReset({ email, redirectTo: '/login' })
        : mode === 'criar'
          // ponytail: nome = parte local do email; campo de nome quando o perfil existir
          ? await authClient.signUp.email({ email, password, name: email.split('@')[0] })
          : await authClient.signIn.email({ email, password });

    setLoading(false);
    if (error) {
      toast.error(error.message || 'Algo deu errado. Tente novamente.');
      return;
    }

    if (token) {
      toast.success('Senha alterada! Entre com a nova senha.');
      navigate('/login', { replace: true });
    } else if (mode === 'esqueci') {
      toast.success('Se o email existir, enviamos um link para redefinir a senha.');
      setMode('entrar');
    } else {
      navigate('/dashboard');
    }
  };

  const title = token ? 'Nova senha' : mode === 'criar' ? 'Criar conta' : mode === 'esqueci' ? 'Esqueci a senha' : 'Entrar';

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <CardTitle>{title}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleSubmit} className="space-y-4">
            {!token && (
              <Input
                type="email"
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
                autoFocus
              />
            )}
            {mode !== 'esqueci' || token ? (
              <Input
                type="password"
                placeholder={token ? 'Nova senha' : 'Senha'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={token || mode === 'criar' ? 'new-password' : 'current-password'}
                minLength={8}
                required
              />
            ) : null}
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Aguarde...' : title}
            </Button>
          </form>

          {!token && (
            <>
              <Button
                variant="outline"
                className="w-full"
                onClick={async () => {
                  const { error } = await authClient.signIn.social({ provider: 'google', callbackURL: '/dashboard' });
                  if (error) toast.error(error.message || 'Não foi possível entrar com Google.');
                }}
              >
                Continuar com Google
              </Button>

              <div className="flex justify-between text-sm text-muted-foreground">
                <button type="button" className="hover:underline" onClick={() => setMode(mode === 'criar' ? 'entrar' : 'criar')}>
                  {mode === 'criar' ? 'Já tenho conta' : 'Criar conta'}
                </button>
                <button type="button" className="hover:underline" onClick={() => setMode(mode === 'esqueci' ? 'entrar' : 'esqueci')}>
                  {mode === 'esqueci' ? 'Voltar' : 'Esqueci a senha'}
                </button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
