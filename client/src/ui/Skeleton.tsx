import type { ReactNode } from 'react';

export function Skeleton({
  className = '',
  width,
  height,
}: {
  className?: string;
  width?: string | number;
  height?: string | number;
}) {
  return (
    <div
      aria-hidden="true"
      style={{ width, height }}
      className={`animate-pulse rounded-md bg-surface-3 motion-reduce:animate-none ${className}`}
    />
  );
}

export function SkeletonRegion({ label, className = '', children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div aria-busy="true" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

export function WorkspaceSkeleton() {
  return (
    <SkeletonRegion label="Loading workspace" className="flex flex-1 flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-4 w-80" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-8 w-36" />
          <Skeleton className="h-8 w-28" />
        </div>
      </div>
      <div className="flex flex-1 flex-col overflow-hidden rounded-lg border border-border bg-surface lg:min-h-[560px] lg:flex-row">
        <div className="space-y-2 border-b border-border p-3 lg:w-56 lg:border-r lg:border-b-0 lg:bg-sidebar">
          <Skeleton className="h-7 w-full" />
          <Skeleton className="h-7 w-full" />
          <Skeleton className="h-7 w-full" />
          <Skeleton className="mt-4 h-24 w-full" />
        </div>
        <div className="flex flex-1 flex-col p-3 gap-3">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="min-h-64 flex-1 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      </div>
    </SkeletonRegion>
  );
}
