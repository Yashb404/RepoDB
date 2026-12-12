import { useEffect } from 'react';
import type { Flash } from '../core/flash';
import { BlueprintPage } from '../pages/blueprint/BlueprintPage';
import { LocalPage } from '../pages/LocalPage';
import { PlaygroundPage } from '../pages/PlaygroundPage';
import type { BlueprintTab } from '../core/route';
import type { EngineStatus } from '../core/runner/engine';
import { useEngine } from '../core/runner/useEngine';

type Props = {
  route:
    | { page: 'playground'; preset: string | null }
    | { page: 'local' }
    | {
        page: 'blueprint';
        slug: string;
        tab: BlueprintTab;
        rev: number | null;
        base?: number | null;
        head?: number | null;
        proposalNumber?: number | null;
      };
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

  if (route.page === 'local') {
    return <LocalPage engine={engine} onFlash={onFlash} />;
  }

  return (
    <BlueprintPage
      key={`${route.slug}:${route.rev ?? 'latest'}`}
      slug={route.slug}
      tab={route.tab}
      rev={route.rev}
      base={route.base ?? null}
      head={route.head ?? null}
      proposalNumber={route.proposalNumber ?? null}
      engine={engine}
      flash={flash}
      onFlash={onFlash}
    />
  );
}
