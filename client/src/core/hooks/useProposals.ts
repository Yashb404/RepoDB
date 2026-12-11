import type {
  AcceptProposalResult,
  CreateProposalRequest,
  CreateProposalResult,
  ProposalDetail,
  ProposalSummary,
} from '@repodb/contract';
import { useCallback, useEffect, useState } from 'react';
import {
  acceptProposal as acceptAction,
  declineProposal as declineAction,
  getProposal as getAction,
  listMyProposals as listMineAction,
  listProposals as listAction,
  propose as proposeAction,
} from '../actions';
import { api } from '../api';
import { diffInputs, type InputDiff } from '../diff';
import { ApiError } from '../errors';
import type { RunInput } from '../runner/types';

const asApiError = (err: unknown) => (err instanceof ApiError ? err : new ApiError('INTERNAL', 0, String(err)));

export function useProposals(slug: string, isOwner: boolean, ownedByYou: boolean) {
  const [proposals, setProposals] = useState<ProposalSummary[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  const reload = useCallback(async () => {
    if (!isOwner) return;
    try {
      const list = await listAction({ api }, slug, { status: 'all' }, ownedByYou);
      setProposals(list);
      setError(null);
    } catch (err) {
      setError(asApiError(err));
    }
  }, [slug, isOwner, ownedByYou]);

  useEffect(() => {
    if (!isOwner) return;
    let live = true;
    listAction({ api }, slug, { status: 'all' }, ownedByYou).then(
      (list) => {
        if (live) {
          setProposals(list);
          setError(null);
        }
      },
      (err: unknown) => {
        if (live) setError(asApiError(err));
      },
    );
    return () => {
      live = false;
    };
  }, [slug, isOwner, ownedByYou]);

  const openCount = proposals ? proposals.filter((p) => p.status === 'open').length : 0;
  return { proposals, openCount, error, reload };
}

export function useProposal(
  slug: string,
  proposalNumber: number | null,
  isOwner: boolean,
  ownedByYou: boolean,
  parentHead: RunInput | null,
) {
  const [detail, setDetail] = useState<ProposalDetail | null>(null);
  const [diff, setDiff] = useState<InputDiff | null>(null);
  const [busy, setBusy] = useState<null | 'accept' | 'decline'>(null);
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    if (!isOwner || proposalNumber === null) return;
    let live = true;
    getAction({ api }, slug, proposalNumber, ownedByYou).then(
      (d) => {
        if (!live) return;
        setDetail(d);
        setDiff(parentHead ? diffInputs(parentHead, d) : null);
        setError(null);
      },
      (err: unknown) => {
        if (live) setError(asApiError(err));
      },
    );
    return () => {
      live = false;
    };
  }, [slug, proposalNumber, isOwner, ownedByYou, parentHead]);

  const accept = async (): Promise<AcceptProposalResult | null> => {
    if (proposalNumber === null) return null;
    setBusy('accept');
    setError(null);
    try {
      return await acceptAction({ api }, slug, proposalNumber, ownedByYou);
    } catch (err) {
      setError(asApiError(err));
      setBusy(null);
      return null;
    }
  };

  const decline = async (): Promise<boolean> => {
    if (proposalNumber === null) return false;
    setBusy('decline');
    setError(null);
    try {
      await declineAction({ api }, slug, proposalNumber, ownedByYou);
      const updated = await getAction({ api }, slug, proposalNumber, ownedByYou);
      setDetail(updated);
      setBusy(null);
      return true;
    } catch (err) {
      setError(asApiError(err));
      setBusy(null);
      return false;
    }
  };

  return { detail, diff, busy, error, accept, decline };
}

export function useOutgoingProposals(
  forkSlug: string,
  parentSlug: string | null,
  isForkOwner: boolean,
  forkOwnedByYou: boolean,
) {
  const [proposals, setProposals] = useState<ProposalSummary[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const reload = useCallback(async () => {
    if (!parentSlug || !isForkOwner) return;
    try {
      const list = await listMineAction({ api }, parentSlug, forkSlug, forkOwnedByYou);
      setProposals(list);
      setError(null);
    } catch (err) {
      // Parent may have expired or been deleted; ignore quietly on load
      setError(asApiError(err));
    }
  }, [parentSlug, forkSlug, isForkOwner, forkOwnedByYou]);

  useEffect(() => {
    if (!parentSlug || !isForkOwner) return;
    let live = true;
    listMineAction({ api }, parentSlug, forkSlug, forkOwnedByYou).then(
      (list) => {
        if (live) {
          setProposals(list);
          setError(null);
        }
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, [parentSlug, forkSlug, isForkOwner, forkOwnedByYou]);

  const propose = async (input: Omit<CreateProposalRequest, 'fromSlug'>): Promise<CreateProposalResult | null> => {
    if (!parentSlug) return null;
    setBusy(true);
    setError(null);
    try {
      const res = await proposeAction({ api }, parentSlug, { ...input, fromSlug: forkSlug }, forkOwnedByYou);
      await reload();
      setBusy(false);
      return res;
    } catch (err) {
      setError(asApiError(err));
      setBusy(false);
      return null;
    }
  };

  return { proposals, busy, error, propose, reload };
}
