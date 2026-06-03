import AsyncStorage from '@react-native-async-storage/async-storage';

const CONFIG_KEY = 'mobmark_translate_config';

export interface TranslateConfig {
  endpoint: string;
  apiKey: string;
  targetLang: string;
  model: string;
}

export async function loadTranslateConfig(): Promise<TranslateConfig | null> {
  try {
    const raw = await AsyncStorage.getItem(CONFIG_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data.endpoint && data.baseUrl) {
      data.endpoint = data.baseUrl.replace(/\/+$/, '') + '/chat/completions';
    }
    return data;
  } catch { return null; }
}

export async function saveTranslateConfig(config: TranslateConfig): Promise<void> {
  await AsyncStorage.setItem(CONFIG_KEY, JSON.stringify(config));
}

/** Stream translation chunks via SSE, calling onChunk for each text delta */
export async function translateTextStream(
  text: string,
  config: TranslateConfig,
  onChunk: (chunk: string) => void,
): Promise<void> {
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
      messages: [
        { role: 'system', content: `Translate the following text to ${config.targetLang}. Return only the translation, no explanation.` },
        { role: 'user', content: text },
      ],
      stream: true,
      max_tokens: 2000,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`API error ${res.status}: ${err.substring(0, 100)}`);
  }

  if (!res.body) throw new Error('Streaming not supported');

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      buffer += decoder.decode(); // flush remaining bytes
      break;
    }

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
        if (content && typeof content === 'string') onChunk(content);
      } catch {}
    }
  }

  // Process any remaining lines after flush
  if (buffer) {
    for (const line of buffer.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data: ')) continue;
      const data = trimmed.slice(6);
      if (data === '[DONE]') break;
      try {
        const parsed = JSON.parse(data);
        const content = parsed.choices?.[0]?.delta?.content;
        if (content && typeof content === 'string') onChunk(content);
      } catch {}
    }
  }
}
