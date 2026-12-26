import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { api, ApiError } from '@/lib/api';
import { keys } from '@/lib/queries';

export const useSession = () => useQuery({ queryKey: keys.me, queryFn: api.me, staleTime: Infinity });

export function RequireSession({ children }: { children: ReactNode }) {
  const { data, error, isPending } = useSession();
  const location = useLocation();
  if (isPending) return <div className="grid h-full place-items-center text-sm text-fg-3">Kola</div>;
  if (error instanceof ApiError && error.status === 401) return <Navigate to="/connexion" replace state={{ from: location.pathname }} />;
  if (!data) return <div className="grid h-full place-items-center text-sm text-fg-3">Connexion au serveur impossible</div>;
  return children;
}
