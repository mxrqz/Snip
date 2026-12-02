'use client';

import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Lock, ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';

export default function ProtectedLinkPage() {
  const params = useParams();
  const navigate = useNavigate();
  const shortCode = params.shortCode as string;
  
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const response = await fetch('/api/verify-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          shortCode,
          password,
        }),
      });

      const data = await response.json();

      if (response.status === 404 || data.success === false) {
        toast.error('Link não encontrado');
        setError('Link não encontrado');
      } else if (data.success && data.valid && /^https?:\/\//i.test(data.url)) {
        toast.success('Senha correta! Redirecionando...');
        // a API devolve o destino; a senha nunca vai para a URL
        setTimeout(() => {
          window.location.href = data.url;
        }, 1000);
      } else {
        toast.error('Senha incorreta. Tente novamente.');
        setError('Senha incorreta. Tente novamente.');
      }
    } catch (error) {
      toast.error('Erro ao verificar senha. Tente novamente.');
      setError('Erro ao verificar senha. Tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-4">
        <Button 
          variant="ghost" 
          onClick={() => navigate('/')}
          className="mb-4"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Voltar
        </Button>

        <Card>
          <CardHeader className="text-center">
            <div className="mx-auto w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center mb-4">
              <Lock className="w-6 h-6 text-primary" />
            </div>
            <CardTitle>Link Protegido</CardTitle>
            <p className="text-sm text-muted-foreground">
              Este link está protegido por senha. Digite a senha para continuar.
            </p>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <Input
                  type="password"
                  placeholder="Digite a senha"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="text-center"
                  autoFocus
                />
                {error && (
                  <p className="text-sm text-red-500 mt-2 text-center">{error}</p>
                )}
              </div>
              <Button 
                type="submit" 
                className="w-full" 
                disabled={loading || !password}
              >
                {loading ? 'Verificando...' : 'Acessar Link'}
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="text-center text-xs text-muted-foreground">
          Código: <code className="bg-muted px-1 py-0.5 rounded">{shortCode}</code>
        </div>
      </div>
    </div>
  );
}