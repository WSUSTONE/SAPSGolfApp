import React, { useMemo } from 'react';
import { Modal, View, Text, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Spacing } from '../../styles/theme';
import { useTheme } from '../../contexts/ThemeContext';

interface ScorePadProps {
  visible: boolean;
  initialValue?: number | null;
  onConfirm: (strokes: number) => void;
  onCancel: () => void;
}

const digitKeys = ['1','2','3','4','5','6','7','8','9','0'];

const ScorePad: React.FC<ScorePadProps> = ({ visible, initialValue, onConfirm, onCancel }) => {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [value, setValue] = React.useState<string>(initialValue ? String(initialValue) : '');
  React.useEffect(() => {
    setValue(initialValue ? String(initialValue) : '');
  }, [initialValue, visible]);

  const handleDigit = (d: string) => {
    // Append digit, limit to 2 chars, clamp to 15
    const next = (value + d).slice(0, 2);
    const n = parseInt(next || '0', 10);
    if (!Number.isFinite(n)) {
      setValue('');
      return;
    }
    const clamped = Math.min(15, Math.max(0, n));
    setValue(String(clamped));
  };

  const handleBackspace = () => {
    if (!value) return;
    const next = value.slice(0, -1);
    setValue(next);
  };

  const handleSave = () => {
    if (!value) {
      onConfirm(0); // empty display = clear the score
      return;
    }
    const n = parseInt(value, 10);
    if (Number.isFinite(n) && n >= 0 && n <= 15) {
      onConfirm(n);
    } else {
      onConfirm(Math.min(15, Math.max(0, isNaN(n) ? 0 : n)));
    }
  };

  return (
    <Modal
      transparent
      visible={visible}
      animationType="fade"
      onRequestClose={onCancel}
      statusBarTranslucent
      presentationStyle="overFullScreen"
      supportedOrientations={["portrait", "landscape"]}
    >
      <View style={[styles.backdrop, { paddingBottom: insets.bottom + Spacing.lg }]}>
        {/* An invisible full-screen Pressable to dismiss when tapping outside the sheet */}
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} accessibilityRole="button" accessibilityLabel="Dismiss score pad" />
        <View style={styles.sheet}>
          <Text style={styles.title}>Enter Strokes</Text>

          <View style={styles.display}><Text style={styles.displayText}>{value || '-'}</Text></View>

          {/* Keypad: 1-9, last row 0, backspace, Save */}
          <View style={styles.grid}>
            {digitKeys.slice(0, 9).map(k => (
              <Pressable key={k} style={styles.key} onPress={() => handleDigit(k)} accessibilityRole="button" accessibilityLabel={`Digit ${k}`}>
                <Text style={styles.keyText}>{k}</Text>
              </Pressable>
            ))}

            {/* Last row: 0, backspace, Save */}
            <Pressable key={'0'} style={styles.key} onPress={() => handleDigit('0')} accessibilityRole="button" accessibilityLabel={`Digit 0`}>
              <Text style={styles.keyText}>0</Text>
            </Pressable>
            <Pressable key={'bksp'} style={[styles.key, styles.keyAlt]} onPress={handleBackspace} accessibilityRole="button" accessibilityLabel={`Backspace`}>
              <Text style={styles.keyText}>⌫</Text>
            </Pressable>
            <Pressable key={'save'} style={[styles.key, styles.keyPrimary]} onPress={handleSave} accessibilityRole="button" accessibilityLabel={`Save`}>
              <Text style={[styles.keyText, styles.keyPrimaryText]}>Save</Text>
            </Pressable>
          </View>

          {/* Bottom row actions (optional): keep Cancel for clarity */}
          <View style={styles.actions}>
            <Pressable style={[styles.btn, styles.cancel]} onPress={onCancel} accessibilityRole="button" accessibilityLabel="Cancel">
              <Text style={styles.btnText}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const makeStyles = (colors: any) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.lg,
  },
  sheet: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: colors.cardBackground,
    borderRadius: 12,
    padding: Spacing.lg,
  },
  title: { fontSize: 18, fontWeight: '700', marginBottom: Spacing.md, color: colors.textPrimary },
  display: {
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  displayText: { fontSize: 36, fontWeight: '800', color: colors.textPrimary },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  key: {
    width: '31%',
    marginBottom: Spacing.sm,
    backgroundColor: colors.cardBackground,
    borderRadius: 8,
    paddingVertical: Spacing.md,
    alignItems: 'center',
  },
  keyAlt: {
    backgroundColor: '#e8ecf1',
  },
  keyPrimary: {
    backgroundColor: Colors.primary,
  },
  keyPrimaryText: {
    color: '#fff',
  },
  keyText: { fontSize: 18, fontWeight: '700', color: colors.textPrimary },
  actions: {
    marginTop: Spacing.md,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
  },
  btn: { paddingVertical: 10, paddingHorizontal: 16, borderRadius: 8 },
  cancel: { backgroundColor: colors.borderLight },
  save: { backgroundColor: Colors.primary },
  btnText: { fontSize: 16, fontWeight: '700', color: colors.textPrimary },
  saveText: { color: '#fff' },
});

export default ScorePad;
