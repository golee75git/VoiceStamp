import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, Vibration, View } from 'react-native';
import { useKeepAwake } from 'expo-keep-awake';

import { useVoiceCaptureSession } from '../hooks/useVoiceCaptureSession';
import { getWakeWordSetting, type WakeWordSetting } from '../services/voiceCaptureSettings';
import {
  normalizeUtterance,
  parseConfirm,
  parseSheetCommand,
  spokenMarks,
  stripWakeWord,
  type SheetField,
  type SheetFieldKey,
} from '../services/voiceCommandParser';

type Props = {
  /** Spoken names of each field, template labels first. */
  fields: SheetField[];
  /** Field that receives the next sentence, or null. */
  target: SheetFieldKey | null;
  onTargetChange: (key: SheetFieldKey | null) => void;
  onFill: (key: SheetFieldKey, value: string) => void;
  onClear: (key: SheetFieldKey) => void;
  onSave: () => void;
  onDiscard: () => void;
};

/** Listens while the save sheet is open and routes each sentence to its field. */
export function VoiceSaveSheetBar({
  fields,
  target,
  onTargetChange,
  onFill,
  onClear,
  onSave,
  onDiscard,
}: Props) {
  useKeepAwake();
  const names = fields.map((field) => field.names[0]);
  const [message, setMessage] = useState(`「${names[1] ?? names[0]} 본관 3층」처럼 말하세요. 「저장」, 「취소」`);
  const [wake, setWake] = useState<WakeWordSetting>({ enabled: false, word: '' });
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const confirmRef = useRef(false);
  confirmRef.current = confirmDiscard;

  useEffect(() => {
    void getWakeWordSetting().then(setWake);
  }, []);

  const nameOf = (key: SheetFieldKey) => fields.find((field) => field.key === key)?.names[0] ?? key;

  const askDiscard = (ask: boolean) => {
    confirmRef.current = ask;
    setConfirmDiscard(ask);
    setMessage(ask ? '저장하지 않고 버릴까요? 「네」 또는 「아니오」' : '계속 입력하세요.');
  };

  const handleUtterance = useCallback(
    (raw: string): boolean => {
      let text = normalizeUtterance(raw);
      if (confirmRef.current) {
        const answer = parseConfirm(text);
        if (answer === 'yes') {
          onDiscard();
          return true;
        }
        if (answer === 'no') {
          askDiscard(false);
          return true;
        }
      }
      if (wake.enabled && !target) {
        const rest = stripWakeWord(text, wake.word);
        if (!rest) return false;
        text = rest;
      }

      const command = parseSheetCommand(text, fields);
      if (command.type === 'save') {
        setMessage('저장합니다.');
        onSave();
        return true;
      }
      if (command.type === 'discard') {
        if (target) {
          onTargetChange(null);
          setMessage('입력을 취소했습니다.');
        } else {
          askDiscard(true);
        }
        return true;
      }
      // After a field name alone, the whole next sentence belongs to that field.
      if (target) {
        const value = spokenMarks(text);
        onFill(target, value);
        onTargetChange(null);
        Vibration.vibrate(60);
        setMessage(`${nameOf(target)}에 넣었습니다: ${value}`);
        return true;
      }
      switch (command.type) {
        case 'field':
          onFill(command.key, command.value);
          Vibration.vibrate(60);
          setMessage(`${nameOf(command.key)}에 넣었습니다: ${command.value}`);
          return true;
        case 'target':
          onTargetChange(command.key);
          Vibration.vibrate(40);
          return true;
        case 'clear':
          onClear(command.key);
          setMessage(`${nameOf(command.key)}을(를) 지웠습니다.`);
          return true;
        default:
          setMessage(`칸 이름을 먼저 말하세요: ${names.join(', ')}`);
          return false;
      }
    },
    [fields, names, onClear, onDiscard, onFill, onSave, onTargetChange, target, wake],
  );

  const { status, heard, notice, resume } = useVoiceCaptureSession({
    contextualStrings: ['저장', '취소', ...names],
    onUtterance: handleUtterance,
  });

  return (
    <View style={styles.bar}>
      <View style={styles.row}>
        <View style={[styles.dot, status === 'listening' ? styles.dotOn : styles.dotOff]} />
        <Text style={styles.status}>{status === 'listening' ? '듣는 중' : status === 'starting' ? '준비 중' : '대기 종료'}</Text>
        {status === 'standby' ? (
          <Pressable style={styles.button} onPress={resume} accessibilityRole="button">
            <Text style={styles.buttonText}>계속 듣기</Text>
          </Pressable>
        ) : null}
      </View>
      {heard ? (
        <Text style={styles.sub} numberOfLines={1}>
          들은 말: {heard}
        </Text>
      ) : null}
      <Text style={styles.message} accessibilityLiveRegion="polite">
        {notice ?? (target ? `다음에 말하는 내용을 「${nameOf(target)}」에 넣습니다.` : message)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { padding: 10, borderRadius: 10, backgroundColor: '#0f172a', gap: 4, marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  dotOn: { backgroundColor: '#ef4444' },
  dotOff: { backgroundColor: '#64748b' },
  status: { flex: 1, color: '#cbd5e1', fontSize: 13, fontWeight: '700' },
  sub: { color: '#94a3b8', fontSize: 12 },
  message: { color: '#fde68a', fontSize: 14, fontWeight: '700' },
  button: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: '#334155' },
  buttonText: { color: '#f8fafc', fontSize: 12, fontWeight: '700' },
});
