import { useEffect } from 'react';
import type { Flash } from '../flash';
import { BlueprintPage } from '../pages/BlueprintPage';
import { PlaygroundPage } from '../pages/PlaygroundPage';
import type { BlueprintTab } from '../route';
import type { EngineStatus } from '../runner/engine';
import { useEngine } from '../runner/useEngine';

type Props = {
  route:
    | { page: 'playground'; preset: string | null }
    | { page: 'blueprint'; slug: string; tab: BlueprintTab; rev: number | null };
  flash: Flash | null;
  onFlash: (flash: Flash | null) => void;
  onStatus: (status: EngineStatus) => void;
};

// Isolates useEngine() (and PGlite/worker) into a lazy-loaded chunk so "/" never downloads Postgres WASM.
export default function WorkspaceShell({ route, flash, onFlash, onStatus }: Props) {
  const engine = useEngine();

  useEffect(() => {
    onStatus(engine.status);
  }, [engine.status, onStatus]);

  if (route.page === 'playground') {
    return <PlaygroundPage key={route.preset ?? 'default'} preset={route.preset} engine={engine} flash={flash} onFlash={onFlash} />;
  }

  return (
    <BlueprintPage
      key={`${route.slug}:${route.rev ?? 'latest'}`}
      slug={route.slug}
      tab={route.tab}
      rev={route.rev}
      engine={engine}
      flash={flash}
      onFlash={onFlash}
    />
  );
}
