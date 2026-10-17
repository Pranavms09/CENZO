import { useCallback, useEffect, useRef, useState } from 'react';
import { RPC_URL, USDC_ADDRESS, RUN_FINISHED_EVENT } from '../config';

const POLL_MS = 60_000;

/** Read-only USDC balanceOf(address) over public JSON-RPC. Units are base units (6 decimals) as BigInt. */
export function useWalletBalance(address: string | null) {
  const [balance, setBalance] = useState<bigint | null>(null);
  const [delta, setDelta] = useState<bigint | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const prev = useRef<bigint | null>(null);
  const deltaTimer = useRef<number | undefined>(undefined);

  const refresh = useCallback(async () => {
    if (!address || !/^0x[0-9a-fA-F]{40}$/.test(address)) return;
    setLoading(true);
    try {
      const data = '0x70a08231' + address.slice(2).toLowerCase().padStart(64, '0');
      const res = await fetch(RPC_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: USDC_ADDRESS, data }, 'latest'] }),
      });
      if (!res.ok) throw new Error(`RPC HTTP ${res.status}`);
      const j = await res.json();
      if (typeof j.result !== 'string' || !/^0x[0-9a-fA-F]*$/.test(j.result)) throw new Error(j.error?.message ?? 'bad RPC result');
      const next = BigInt(j.result === '0x' ? '0x0' : j.result);
      if (prev.current !== null && next !== prev.current) {
        setDelta(next - prev.current);
        window.clearTimeout(deltaTimer.current);
        deltaTimer.current = window.setTimeout(() => setDelta(null), 10_000);
      }
      prev.current = next;
      setBalance(next);
      setError(null);
      setUpdatedAt(new Date());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [address]);

  useEffect(() => {
    prev.current = null;
    setBalance(null);
    refresh();
    const id = window.setInterval(refresh, POLL_MS);
    window.addEventListener(RUN_FINISHED_EVENT, refresh);
    return () => {
      window.clearInterval(id);
      window.removeEventListener(RUN_FINISHED_EVENT, refresh);
    };
  }, [refresh]);

  return { balance, delta, refresh, loading, error, updatedAt };
}
