import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Runs `fn` whenever `key` changes (or `reload()` is called) and tracks its result.
 * Loading is derived from whether the stored result belongs to the current key,
 * so no state is set synchronously inside the effect.
 *
 * @template T
 * @param {() => Promise<T>} fn
 * @param {string} key  changes to this value trigger a new request
 * @returns {{ status: 'loading'|'ready'|'error', data: T|undefined, error: unknown,
 *            reload: () => void, setData: (updater: T | ((prev: T) => T)) => void }}
 */
export function useAsync(fn, key) {
    const fnRef = useRef(fn);
    const [nonce, setNonce] = useState(0);
    const [state, setState] = useState({ key: null, status: 'loading', data: undefined, error: null });
    const requestKey = `${key}#${nonce}`;

    useEffect(() => {
        fnRef.current = fn;
    });

    useEffect(() => {
        let alive = true;
        fnRef.current().then(
            data => alive && setState({ key: requestKey, status: 'ready', data, error: null }),
            error => alive && setState({ key: requestKey, status: 'error', data: undefined, error }),
        );
        return () => {
            alive = false;
        };
    }, [requestKey]);

    const reload = useCallback(() => setNonce(n => n + 1), []);
    const setData = useCallback(
        updater => setState(s => ({ ...s, data: typeof updater === 'function' ? updater(s.data) : updater })),
        [],
    );

    const current = state.key === requestKey ? state : { status: 'loading', data: undefined, error: null };
    return { status: current.status, data: current.data, error: current.error, reload, setData };
}
