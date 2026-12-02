import { StyleSheet } from 'react-native';

export const palette = {
  background: '#e9eee7',
  surface: '#f4f5ed',
  ink: '#263b37',
  muted: '#4c635b',
  teal: '#315f52',
  tint: '#dde9dd',
  line: '#cbd6ca'
};

export const ui = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.background },
  content: { width: '100%', maxWidth: 700, alignSelf: 'center', paddingHorizontal: 16, paddingBottom: 36, gap: 16 },
  hero: { padding: 20, backgroundColor: '#dce8dc', borderColor: '#bacdbd', borderWidth: 1, borderRadius: 18, gap: 8 },
  title: { color: palette.ink, fontSize: 29, lineHeight: 35, fontWeight: '600' },
  subtitle: { color: palette.muted, fontSize: 15, lineHeight: 21 },
  card: { borderRadius: 14, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.surface, padding: 16, gap: 12 },
  heading: { fontSize: 20, fontWeight: '700', color: palette.ink },
  body: { fontSize: 16, lineHeight: 22, color: palette.ink },
  strong: { fontSize: 16, lineHeight: 22, fontWeight: '700', color: palette.ink },
  quiet: { fontSize: 15, lineHeight: 21, color: palette.muted },
  input: { paddingVertical: 10, paddingHorizontal: 12, minHeight: 48, borderWidth: 1, borderColor: '#778d81', borderRadius: 9, fontSize: 16, color: palette.ink, backgroundColor: palette.surface },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  hidden: { display: 'none' },
  button: { justifyContent: 'center', alignItems: 'center', minHeight: 46, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 9 },
  primaryButton: { backgroundColor: palette.teal },
  secondaryButton: { borderWidth: 1, borderColor: '#9dbbb6', backgroundColor: palette.surface },
  buttonText: { fontSize: 15, fontWeight: '600', textAlign: 'center' },
  schemeOption: { padding: 12, minHeight: 52, borderWidth: 1, borderColor: palette.line, borderRadius: 9, gap: 3 },
  schemeSelected: { backgroundColor: palette.tint, borderColor: palette.teal },
  dues: { padding: 14, backgroundColor: palette.tint, borderRadius: 10, gap: 6 },
  myLedger: { padding: 14, backgroundColor: palette.tint, borderRadius: 10, gap: 10 },
  myLedgerTotal: { flexGrow: 1, padding: 10, backgroundColor: palette.surface, borderRadius: 9 },
  segment: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', minHeight: 46, paddingHorizontal: 10, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.surface, borderRadius: 9 },
  ledgerRow: { borderTopWidth: 1, borderTopColor: palette.line, paddingTop: 10, gap: 5 },
  progressTrack: { height: 8, overflow: 'hidden', backgroundColor: palette.line, borderRadius: 4 },
  progressFill: { height: '100%', backgroundColor: palette.teal, borderRadius: 4 }
});
