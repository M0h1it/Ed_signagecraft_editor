/**
 * useUndoRedo.js
 * Generic undo/redo stack for any state value.
 * Usage: const [state, setState, undo, redo, canUndo, canRedo] = useUndoRedo(init)
 */
import { useState, useCallback, useRef } from "react";

const MAX_HISTORY = 50;

export default function useUndoRedo(initialState) {
  const [state, setStateRaw] = useState(initialState);
  const past = useRef([]);
  const future = useRef([]);
  const stateRef = useRef(initialState);

  const setState = useCallback((newStateOrFn, skipHistory = false) => {
    setStateRaw((prev) => {
      const next =
        typeof newStateOrFn === "function" ? newStateOrFn(prev) : newStateOrFn;

      if (!skipHistory) {
        past.current = [...past.current.slice(-MAX_HISTORY + 1), prev];
        future.current = [];
      }

      stateRef.current = next;
      return next;
    });
  }, []);

  const undo = useCallback(() => {
    if (past.current.length === 0) return;
    const prev = past.current[past.current.length - 1];
    past.current = past.current.slice(0, -1);
    future.current = [
      stateRef.current,
      ...future.current.slice(0, MAX_HISTORY - 1),
    ];
    stateRef.current = prev;
    setStateRaw(prev);
  }, []);

  const redo = useCallback(() => {
    if (future.current.length === 0) return;
    const next = future.current[0];
    future.current = future.current.slice(1);
    past.current = [...past.current.slice(-MAX_HISTORY + 1), stateRef.current];
    stateRef.current = next;
    setStateRaw(next);
  }, []);

  const canUndo = past.current.length > 0;
  const canRedo = future.current.length > 0;

  return [state, setState, undo, redo, canUndo, canRedo];
}
