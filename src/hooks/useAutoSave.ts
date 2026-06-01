// src/hooks/useAutoSave.ts

import { useRef, useCallback, useEffect } from 'react';
import { writeFile } from '../services/file.service';
import { useApp } from '../context/AppContext';

export function useAutoSave(delayMs: number = 2000) {
  const { state } = useApp();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savingRef = useRef(false);

  const save = useCallback(async () => {
    if (!state.currentFile || savingRef.current) return;
    savingRef.current = true;
    try {
      await writeFile(state.currentFile.uri, state.currentFile.content);
    } catch (err) {
      console.warn('Auto-save failed:', err);
    } finally {
      savingRef.current = false;
    }
  }, [state.currentFile]);

  // Debounced save on content change
  useEffect(() => {
    if (!state.currentFile) return;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(save, delayMs);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [state.currentFile?.content, delayMs, save]);

  // Save on unmount
  useEffect(() => {
    return () => {
      save();
    };
  }, [save]);

  return { save };
}
