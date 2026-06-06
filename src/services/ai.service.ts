// src/services/ai.service.ts

import AsyncStorage from '@react-native-async-storage/async-storage';
import { AIMessage, AIConfig } from '../types';
import { loadTranslateConfig } from './translate.service';

export const AI_CONFIG_KEY = 'mobmark_ai_config';

export async function loadAIConfig(): Promise<AIConfig | null> {
  try {
    const raw = await AsyncStorage.getItem(AI_CONFIG_KEY);
    if (raw) return JSON.parse(raw) as AIConfig;
    // Fallback: try translation config
    const tc = await loadTranslateConfig();
    if (tc?.endpoint && tc?.apiKey && tc?.model) {
      return { endpoint: tc.endpoint, apiKey: tc.apiKey, model: tc.model };
    }
    return null;
  } catch { return null; }
}

export async function saveAIConfig(config: AIConfig): Promise<void> {
  await AsyncStorage.setItem(AI_CONFIG_KEY, JSON.stringify(config));
}

export async function chatStream(
  messages: AIMessage[],
  onChunk: (chunk: string) => void,
): Promise<void> {
  const config = await loadAIConfig();
  if (!config || !config.endpoint || !config.apiKey || !config.model) {
    throw new Error('AI not configured. Set up in Settings → AI.');
  }

  const url = config.endpoint.includes('/chat/completions')
    ? config.endpoint
    : config.endpoint.replace(/\/+$/, '') + '/chat/completions';

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model,
      messages,
      stream: true,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`API error ${res.status}: ${err.substring(0, 200)}`);
  }

  if (!res.body) throw new Error('Streaming not supported');

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) { buffer += decoder.decode(); break; }
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data: ')) continue;
      const data = trimmed.slice(6);
      if (data === '[DONE]') return;
      try {
        const parsed = JSON.parse(data);
        const content = parsed.choices?.[0]?.delta?.content;
        if (content) onChunk(content);
      } catch {}
    }
  }

  if (buffer) {
    for (const line of buffer.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data: ')) continue;
      const data = trimmed.slice(6);
      if (data === '[DONE]') break;
      try {
        const parsed = JSON.parse(data);
        const content = parsed.choices?.[0]?.delta?.content;
        if (content) onChunk(content);
      } catch {}
    }
  }
}
