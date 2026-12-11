import { useState } from 'react';
import { Header } from './components/Header';
import type { Flash } from './flash';
import { BlueprintPage } from './pages/BlueprintPage';
import { HomePage } from './pages/HomePage';
import { NotFound } from './pages/NotFound';
import { useRoute } from './route';
import { useEngine } from './runner/useEngine';

// The engine lives here so Postgres stays warm across page changes.
export function App() {
  const route = useRoute();
  const engine = useEngine();
  const [flash, setFlash] = useState<Flash | null>(null);

  return (
    <div className="mx-auto flex min-h-dvh max-w-[1480px] flex-col gap-6 px-5 pt-8 pb-28 lg:px-8 lg:pb-8">
      <Header status={engine.status} uploaded={route.page === 'blueprint' ? 'this SQL, readable via its link' : 'nothing until you save'} />

      {route.page === 'home' && <HomePage engine={engine} flash={flash} onFlash={setFlash} />}
      {route.page === 'blueprint' && (
        <BlueprintPage key={`${route.slug}:${route.rev ?? 'latest'}`} slug={route.slug} rev={route.rev} engine={engine} flash={flash} onFlash={setFlash} />
      )}
      {route.page === 'missing' && <NotFound />}

      <footer className="flex flex-wrap justify-between gap-2 text-[10.5px] text-chalk-faint">
        <span>Postgres compiled to WebAssembly (PGlite). Every run starts from an empty database.</span>
        <a className="underline decoration-dotted underline-offset-4 hover:text-chalk-dim" href="https://github.com/Yashb404/RepoDB">
          source
        </a>
      </footer>
    </div>
  );
}
