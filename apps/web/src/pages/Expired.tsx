import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Home } from 'lucide-react';

export default function Expired() {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="max-w-md w-full text-center space-y-8">
        <div className="space-y-4">
          <h2 className="text-2xl font-semibold text-foreground">Link expirado</h2>
          <p className="text-muted-foreground">
            Este link chegou à data de expiração e não está mais disponível.
          </p>
        </div>

        <Button asChild variant="default">
          <Link to="/">
            <Home className="w-4 h-4 mr-2" />
            Voltar ao início
          </Link>
        </Button>
      </div>
    </div>
  );
}
