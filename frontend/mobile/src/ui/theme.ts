import { StyleSheet } from 'react-native';

export const palette = {
  background: '#f1f5f7',
  surface: '#ffffff',
  ink: '#162b35',
  muted: '#465e69',
  teal: '#08635c',
  navy: '#123640',
  tint: '#e4f3ef',
  line: '#cddbe0'
};

export const ui = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.background },
  content: { width: '100%', maxWidth: 700, alignSelf: 'center', paddingHorizontal: 16, paddingBottom: 36, gap: 16 },
  hero: { padding: 20, backgroundColor: palette.navy, borderRadius: 18, gap: 8 },
  title: { color: '#ffffff', fontSize: 29, fontWeight: '700' },
  subtitle: { color: '#d3ede7', fontSize: 15 },
  card: { borderRadius: 14, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.surface, padding: 16, gap: 12 },
  heading: { fontSize: 20, fontWeight: '700', color: palette.ink },
  body: { fontSize: 16, color: palette.ink },
  quiet: { fontSize: 15, color: palette.muted },
  input: { paddingVertical: 10, paddingHorizontal: 12, minHeight: 48, borderWidth: 1, borderColor: '#8299a4', borderRadius: 9, fontSize: 16, color: palette.ink, backgroundColor: palette.surface },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  button: { justifyContent: 'center', alignItems: 'center', minHeight: 46, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 9 },
  primaryButton: { backgroundColor: palette.teal },
  secondaryButton: { borderWidth: 1, borderColor: '#9dbbb6', backgroundColor: palette.surface },
  buttonText: { fontSize: 15, fontWeight: '600', textAlign: 'center' },
  schemeOption: { padding: 12, minHeight: 52, borderWidth: 1, borderColor: palette.line, borderRadius: 9, gap: 3 },
  schemeSelected: { backgroundColor: palette.tint, borderColor: palette.teal },
  dues: { padding: 12, backgroundColor: palette.tint, borderRadius: 10, gap: 6 }
});
