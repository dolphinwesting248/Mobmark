// src/services/ai-sessions.service.ts

import * as FileSystem from 'expo-file-system/legacy';
import { AISession } from '../types';

function sidecarPath(fileUri: string): string {
  return fileUri.replace(/\.md$/, '.md.ai.json');
}

export async function loadSessions(fileUri: string): Promise<AISession[]> {
  try {
    const sp = sidecarPath(fileUri);
    const exists = await FileSystem.getInfoAsync(sp);
    if (!exists.exists) return [];
    const raw = await FileSystem.readAsStringAsync(sp, { encoding: FileSystem.EncodingType.UTF8 });
    return JSON.parse(raw) as AISession[];
  } catch {
    return [];
  }
}

export async function saveSessions(fileUri: string, sessions: AISession[]): Promise<void> {
  try {
    const sp = sidecarPath(fileUri);
    await FileSystem.writeAsStringAsync(sp, JSON.stringify(sessions, null, 2), { encoding: FileSystem.EncodingType.UTF8 });
  } catch {}
}

export function createSession(fileUri: string, context: string, title: string): AISession {
  const now = Date.now();
  return {
    id: 'sess_' + now + '_' + Math.random().toString(36).slice(2, 6),
    title: title.substring(0, 60),
    fileUri,
    context,
    messages: [],
    createdAt: now,
    updatedAt: now,
  };
}
