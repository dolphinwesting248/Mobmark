// defaultTheme.ts — JS theme for react-native-markdown-display
// Converts CSS variable values from default.css into RN StyleSheet properties

export const defaultThemeStyles = {
  // --- Container ---
  body: {
    color: '#6b625a',
    fontSize: 16,
    lineHeight: 26,
  },

  // --- Headings ---
  heading1: {
    color: '#1c1815',
    fontFamily: 'Georgia',
    fontWeight: '600' as const,
    fontSize: 29,
    lineHeight: 34,
    marginTop: 8,
    marginBottom: 11,
  },
  heading2: {
    color: '#1c1815',
    fontFamily: 'Georgia',
    fontWeight: '600' as const,
    fontSize: 24,
    lineHeight: 29,
    marginTop: 23,
    marginBottom: 11,
  },
  heading3: {
    color: '#1c1815',
    fontFamily: 'Georgia',
    fontWeight: '600' as const,
    fontSize: 20,
    lineHeight: 26,
    marginTop: 23,
    marginBottom: 11,
  },
  heading4: {
    color: '#1c1815',
    fontFamily: 'Georgia',
    fontWeight: '600' as const,
    fontSize: 18,
    marginTop: 23,
    marginBottom: 11,
  },
  heading5: {
    color: '#1c1815',
    fontFamily: 'Georgia',
    fontWeight: '600' as const,
    fontSize: 16,
    marginTop: 23,
    marginBottom: 11,
  },
  heading6: {
    color: '#72695e',
    fontFamily: 'Georgia',
    fontWeight: '600' as const,
    fontSize: 16,
    marginTop: 23,
    marginBottom: 11,
  },

  // --- Paragraph ---
  paragraph: {
    marginTop: 0,
    marginBottom: 12,
  },

  // --- Text ---
  text: {
    color: '#6b625a',
    fontSize: 16,
    lineHeight: 26,
  },

  // --- Bold / Italic / Strikethrough ---
  strong: {
    fontFamily: 'Georgia',
    fontWeight: '800' as const,
    color: '#0f0c0a',
  },
  em: {
    fontStyle: 'italic' as const,
  },
  s: {
    textDecorationLine: 'line-through' as const,
    color: '#72695e',
  },

  // --- Link ---
  link: {
    color: '#bc6a3a',
    textDecorationLine: 'none' as const,
  },

  // --- Blockquote ---
  blockquote: {
    borderLeftWidth: 2,
    borderLeftColor: '#d8cbbb',
    backgroundColor: '#f3ede5',
    paddingVertical: 9,
    paddingHorizontal: 16,
    borderRadius: 10,
    marginVertical: 12,
  },

  // --- Code Block (fenced) ---
  code_block: {
    fontFamily: 'monospace',
    backgroundColor: '#fcfcfa',
    borderWidth: 1,
    borderColor: '#e9e2d8',
    borderRadius: 8,
    padding: 16,
    fontSize: 14,
    lineHeight: 22,
    color: '#1c1815',
    marginVertical: 14,
  },
  fence: {
    fontFamily: 'monospace',
    backgroundColor: '#fcfcfa',
    color: '#1c1815',
    fontSize: 14,
    lineHeight: 22,
  },

  // --- Inline Code ---
  code_inline: {
    fontFamily: 'monospace',
    backgroundColor: '#f2eeea',
    color: '#b14a40',
    borderWidth: 1,
    borderColor: '#d7cec5',
    borderRadius: 12,
    paddingHorizontal: 6,
    paddingVertical: 2,
    fontSize: 14,
  },

  // --- Lists ---
  bullet_list: {
    paddingLeft: 8,
  },
  ordered_list: {
    paddingLeft: 8,
  },
  list_item: {
    paddingLeft: 4,
    marginBottom: 4,
  },

  // --- Horizontal Rule ---
  hr: {
    height: 1,
    backgroundColor: '#ddd5ca',
    marginVertical: 26,
    opacity: 0.75,
  },

  // --- Table ---
  table: {
    borderTopWidth: 1,
    borderTopColor: '#cbb9a6',
    borderBottomWidth: 1,
    borderBottomColor: '#cbb9a6',
    marginVertical: 12,
  },
  thead: {
    borderBottomWidth: 1,
    borderBottomColor: '#cbb9a6',
  },
  th: {
    fontFamily: 'Georgia',
    fontWeight: '600' as const,
    color: '#1c1815',
    fontSize: 15,
    lineHeight: 22,
    paddingVertical: 12,
    paddingRight: 18,
    textAlign: 'left' as const,
  },
  td: {
    fontSize: 15,
    lineHeight: 23,
    paddingVertical: 12,
    paddingRight: 18,
  },
  tr: {
    borderBottomWidth: 0.26,
    borderBottomColor: 'rgba(114, 105, 94, 0.26)',
  },
};
