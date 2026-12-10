import { useEffect, useState } from 'react';

type Health = { status: string; db: string; scannerRules: number };

// Placeholder screen for the deployment spike: shows the current path (deep-link check)
// and the API health response (same-origin /api check).
export function App() {
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json() as Promise<Health>)
      .then(setHealth)
      .catch((err: unknown) => setError(String(err)));
  }, []);

  return (
    <main className="mx-auto max-w-2xl p-8 font-mono text-sm">
      <h1 className="mb-4 text-2xl font-semibold">RepoDB</h1>
      <p>path: {window.location.pathname}</p>
      <p>api: {error ?? (health ? JSON.stringify(health) : 'loading…')}</p>
    </main>
  );
}
