import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  Vibration,
  View,
} from 'react-native';
import { useKeepAwake } from 'expo-keep-awake';

import { useVoiceCaptureSession } from '../hooks/useVoiceCaptureSession';
import {
  extractStampGroupFromImagePath,
  formatStampGroupName,
  normalizeStampGroupName,
  refreshStampGroupDate,
  resolveImageUri,
} from '../services/fileService';
import { getCurrentSiteName, setCurrentSiteName } from '../services/settingsService';
import { getActiveStampFieldTemplateStatus } from '../services/stampFieldTemplates';
import { listKnownStampGroupFolders } from '../services/stampFolderService';
import { appendStampMemo, getStampById, listStamps } from '../services/stampRepository';
import {
  DEFAULT_WAKE_WORD,
  getWakeWordSetting,
  listVoiceSites,
  rememberVoiceSite,
  setWakeWordSetting,
  WAKE_WORD_MAX,
  type WakeWordSetting,
} from '../services/voiceCaptureSettings';
import {
  compactText,
  normalizeUtterance,
  parseConfirm,
  parseVoiceCommand,
  spokenMarks,
  stripWakeWord,
} from '../services/voiceCommandParser';
import { matchSite, tidySiteName } from '../services/voiceSiteMatch';

const REPEAT_BLOCK_MS = 2000;
/** After 「설명 추가」 alone, the next sentence is the description. */
const DESCRIPTION_WAIT_MS = 20000;

type PendingSite = { candidates: string[]; spoken: string; capture: { quick: boolean } | null };

type Props = {
  /** Takes one photo. review opens the save sheet, otherwise it is saved at once. */
  onCapture: (review: boolean) => Promise<boolean>;
  onSiteChanged: () => void;
  /** Photo taken on this camera screen, or null before the first one. */
  getLastStampId: () => string | null;
  onExit: () => void;
};

/** 「20261213_강릉초」 → 「강릉초」, a date-only folder → ''. */
function siteFromGroup(group: string): string {
  return group.replace(/^\d{8}(_|$)/, '');
}

async function readSiteState(): Promise<{ site: string; count: number }> {
  const saved = await getCurrentSiteName();
  const now = Date.now();
  const group = normalizeStampGroupName(
    saved ? refreshStampGroupDate(saved, now) : formatStampGroupName(now),
  );
  const stamps = await listStamps();
  const count = stamps.filter(
    (stamp) => extractStampGroupFromImagePath(stamp.imagePath) === group,
  ).length;
  return { site: siteFromGroup(saved), count };
}

async function listKnownSites(): Promise<string[]> {
  const groups = await listKnownStampGroupFolders();
  return [...new Set([...groups.map(siteFromGroup), ...(await listVoiceSites())].filter(Boolean))];
}

export function VoiceCaptureOverlay({
  onCapture,
  onSiteChanged,
  getLastStampId,
  onExit,
}: Props) {
  useKeepAwake();
  const [site, setSite] = useState('');
  const [count, setCount] = useState(0);
  const [templateName, setTemplateName] = useState<string | null>(null);
  const [message, setMessage] = useState('「찍어」 또는 「강릉초 현장 시작」이라고 말하세요.');
  const [pending, setPending] = useState<PendingSite | null>(null);
  const [wake, setWake] = useState<WakeWordSetting>({ enabled: false, word: DEFAULT_WAKE_WORD });
  const [wakeDraft, setWakeDraft] = useState<WakeWordSetting | null>(null);

  const pendingRef = useRef<PendingSite | null>(null);
  pendingRef.current = pending;
  const wakeRef = useRef(wake);
  wakeRef.current = wake;
  const busyRef = useRef(false);
  const lastRef = useRef({ key: '', at: 0 });
  /** One sentence said while another command was still running. */
  const queuedRef = useRef<string | null>(null);
  const handleRef = useRef<(raw: string) => boolean>(() => false);
  useEffect(
    () => () => {
      // Nothing held back may run after this screen is gone.
      queuedRef.current = null;
      handleRef.current = () => false;
    },
    [],
  );
  const pulse = useRef(new Animated.Value(1)).current;
  const [photo, setPhoto] = useState<{ id: string; uri: string; memo: string } | null>(null);
  const photoRef = useRef(photo);
  photoRef.current = photo;
  const [dictating, setDictating] = useState(false);
  const dictationRef = useRef<{ stampId: string; timer: ReturnType<typeof setTimeout> } | null>(null);

  const refresh = useCallback(async () => {
    const state = await readSiteState();
    setSite(state.site);
    setCount(state.count);
    return state;
  }, []);

  useEffect(() => {
    void refresh();
    void getWakeWordSetting().then(setWake);
    void getActiveStampFieldTemplateStatus().then((status) => {
      setTemplateName(status.kind === 'none' ? null : status.name);
    });
  }, [refresh]);

  const endDictation = useCallback((text?: string) => {
    if (dictationRef.current) clearTimeout(dictationRef.current.timer);
    dictationRef.current = null;
    setDictating(false);
    if (text) setMessage(text);
  }, []);

  useEffect(() => () => endDictation(), [endDictation]);

  const addDescription = useCallback(async (stampId: string, text: string) => {
    if (!(await appendStampMemo(stampId, text))) {
      setMessage('설명을 저장하지 못했습니다.');
      return;
    }
    const updated = await getStampById(stampId);
    setPhoto((shown) => (updated && shown?.id === stampId ? { ...shown, memo: updated.memo } : shown));
    Vibration.vibrate(80);
    setMessage(`설명을 저장했습니다: ${text}`);
  }, []);

  const showLastPhoto = useCallback(async () => {
    const id = getLastStampId() ?? (await listStamps())[0]?.id;
    const stamp = id ? await getStampById(id) : null;
    if (!stamp || stamp.deletedAt) {
      setMessage('보여줄 사진이 없습니다.');
      return;
    }
    setPhoto({ id: stamp.id, uri: resolveImageUri(stamp.imagePath), memo: stamp.memo });
    setMessage('「닫아」라고 말하면 닫습니다.');
  }, [getLastStampId]);

  const capture = useCallback(async (quick: boolean) => {
    setPhoto(null);
    setMessage(quick ? '촬영·저장 중…' : '촬영 중…');
    if (!(await onCapture(!quick))) {
      setMessage('저장하지 못했습니다. 다시 말해 주세요.');
      Vibration.vibrate([0, 200, 100, 200]);
      return;
    }
    Vibration.vibrate(80);
    if (!quick) return; // The save sheet takes over.
    const state = await refresh();
    setMessage(`${state.site || '미분류'}에 저장 · ${state.count}번째`);
  }, [onCapture, refresh]);

  const applySite = useCallback(
    async (name: string, thenCapture: { quick: boolean } | null) => {
      await setCurrentSiteName(formatStampGroupName(Date.now(), name));
      await rememberVoiceSite(name);
      onSiteChanged();
      const state = await refresh();
      setMessage(`${state.site}(으)로 설정했습니다.`);
      Vibration.vibrate(40);
      if (thenCapture) await capture(thenCapture.quick);
    },
    [capture, onSiteChanged, refresh],
  );

  const chooseSite = useCallback(
    async (name: string) => {
      const current = pendingRef.current;
      if (!current || busyRef.current) return;
      busyRef.current = true;
      pendingRef.current = null;
      setPending(null);
      try {
        await applySite(name, current.capture);
      } finally {
        busyRef.current = false;
      }
    },
    [applySite],
  );

  const cancelPending = useCallback(() => {
    pendingRef.current = null;
    setPending(null);
    setMessage('취소했습니다.');
  }, []);

  const run = useCallback(
    async (text: string) => {
      const command = parseVoiceCommand(text);
      switch (command.action) {
        case 'CAPTURE':
          await capture(command.quick);
          return;
        case 'SET_SITE':
        case 'CAPTURE_WITH_SITE': {
          const thenCapture = command.action === 'CAPTURE_WITH_SITE' ? { quick: command.quick } : null;
          const match = matchSite(command.siteName, await listKnownSites());
          if (match.kind === 'exact') {
            await applySite(match.name, thenCapture);
            return;
          }
          const spoken = tidySiteName(command.siteName);
          const next = {
            candidates: match.kind === 'similar' ? match.candidates : [],
            spoken,
            capture: thenCapture,
          };
          pendingRef.current = next;
          setPending(next);
          setMessage(
            next.candidates.length > 0
              ? '비슷한 현장이 있습니다. 골라 주세요.'
              : `새 현장 「${spoken}」 만들까요? 「네」 또는 「아니오」`,
          );
          Vibration.vibrate([0, 40, 80, 40]);
          return;
        }
        case 'END_SITE':
          await setCurrentSiteName('');
          onSiteChanged();
          await refresh();
          setMessage('현장을 종료했습니다. 이후 사진은 미분류로 저장합니다.');
          return;
        case 'SHOW_SITE': {
          const state = await refresh();
          setMessage(state.site ? `현재 현장: ${state.site}` : '지정된 현장이 없습니다.');
          return;
        }
        case 'STOP':
          onExit();
          return;
        case 'CANCEL':
          setMessage('취소했습니다.');
          return;
        case 'DESCRIPTION': {
          // The photo on screen comes first: it is what the user is looking at.
          const stampId = photoRef.current?.id ?? getLastStampId();
          if (!stampId) {
            setMessage('먼저 사진을 찍어 주세요.');
            return;
          }
          if (command.text) {
            await addDescription(stampId, command.text);
            return;
          }
          endDictation();
          dictationRef.current = {
            stampId,
            timer: setTimeout(() => endDictation('설명 입력을 마쳤습니다.'), DESCRIPTION_WAIT_MS),
          };
          setDictating(true);
          setMessage('설명을 말씀하세요. 「취소」로 그만둡니다.');
          Vibration.vibrate(40);
          return;
        }
        case 'SHOW_LAST':
          await showLastPhoto();
          return;
        case 'CLOSE_PHOTO':
          setPhoto(null);
          return;
        case 'CATEGORY':
          setMessage('촬영 구분 명령은 다음 버전에서 지원합니다.');
          return;
        default:
          setMessage('알아듣지 못했습니다.');
      }
    },
    [
      addDescription,
      applySite,
      capture,
      endDictation,
      getLastStampId,
      onExit,
      onSiteChanged,
      refresh,
      showLastPhoto,
    ],
  );

  const handleUtterance = useCallback(
    (raw: string): boolean => {
      let text = normalizeUtterance(raw);
      // Description mode: the whole sentence is text, even if it says 「촬영」.
      const dictation = dictationRef.current;
      if (dictation && text) {
        if (/^취소(해|해줘)?$/.test(compactText(text))) {
          endDictation('설명 입력을 취소했습니다.');
          return true;
        }
        endDictation();
        void addDescription(dictation.stampId, spokenMarks(text)).catch(() => setMessage('설명을 저장하지 못했습니다.'));
        return true;
      }
      const waiting = pendingRef.current;
      if (waiting) {
        const answer = parseConfirm(text);
        if (answer === 'no') {
          cancelPending();
          return true;
        }
        if (answer === 'yes') {
          if (waiting.candidates.length <= 1) {
            void chooseSite(waiting.candidates[0] ?? waiting.spoken);
          }
          return true;
        }
      }

      const setting = wakeRef.current;
      if (setting.enabled) {
        const rest = stripWakeWord(text, setting.word);
        if (!rest) return false;
        text = rest;
      }
      if (parseVoiceCommand(text).action === 'UNKNOWN') {
        if (!waiting) setMessage('명령이 아닙니다.');
        return false;
      }

      // One command at a time, and the same sentence twice in a row runs once.
      const key = compactText(text);
      const now = Date.now();
      if (busyRef.current) {
        if (lastRef.current.key !== key) {
          queuedRef.current = raw;
          setMessage('저장이 끝나면 이어서 처리합니다.');
        }
        return true;
      }
      if (lastRef.current.key === key && now - lastRef.current.at < REPEAT_BLOCK_MS) return true;
      lastRef.current = { key, at: now };
      busyRef.current = true;
      pendingRef.current = null;
      setPending(null);
      void run(text)
        .catch(() => setMessage('명령을 처리하지 못했습니다.'))
        .finally(() => {
          busyRef.current = false;
          lastRef.current = { key, at: Date.now() };
          const next = queuedRef.current;
          queuedRef.current = null;
          // A moment later, so the screen has the state the finished command left.
          if (next) setTimeout(() => handleRef.current(next), 300);
        });
      return true;
    },
    [addDescription, cancelPending, chooseSite, endDictation, run],
  );

  handleRef.current = handleUtterance;

  const { status, heard, notice, pushToTalk, resume } = useVoiceCaptureSession({
    contextualStrings: ['찍어', '사진 찍어', '현장 시작', '현장 종료', wake.word],
    onUtterance: handleUtterance,
  });

  useEffect(() => {
    if (status !== 'listening') {
      pulse.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.5, duration: 600, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 600, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, status]);

  const saveWake = async () => {
    if (!wakeDraft) return;
    setWake(await setWakeWordSetting(wakeDraft));
    setWakeDraft(null);
  };

  return (
    <View style={styles.panel}>
      <View style={styles.row}>
        <Animated.View
          style={[
            styles.dot,
            status === 'listening' ? styles.dotOn : styles.dotOff,
            { transform: [{ scale: pulse }] },
          ]}
        />
        <Text style={styles.status}>
          {status === 'listening' ? '듣는 중' : status === 'starting' ? '준비 중' : '대기 종료'}
        </Text>
        <Text style={styles.site} numberOfLines={1}>
          {site || '미분류'} · {count}장
        </Text>
      </View>
      <Text style={styles.sub} numberOfLines={1}>
        템플릿: {templateName ?? '기본'}
      </Text>
      {heard ? (
        <Text style={styles.sub} numberOfLines={1}>
          들은 말: {heard}
        </Text>
      ) : null}
      <Text style={styles.message} accessibilityLiveRegion="polite">
        {notice ?? message}
      </Text>

      {dictating ? (
        <View style={styles.buttons}>
          <Pressable style={styles.button} onPress={() => endDictation('설명 입력을 취소했습니다.')}>
            <Text style={styles.buttonText}>설명 취소</Text>
          </Pressable>
        </View>
      ) : null}

      {photo ? (
        <View style={styles.photoBox}>
          <Image source={{ uri: photo.uri }} style={styles.photo} resizeMode="contain" />
          {photo.memo ? <Text style={styles.sub}>{photo.memo}</Text> : null}
          <Pressable style={styles.button} onPress={() => setPhoto(null)}>
            <Text style={styles.buttonText}>사진 닫기</Text>
          </Pressable>
        </View>
      ) : null}

      {pending ? (
        <View style={styles.buttons}>
          {pending.candidates.map((name) => (
            <Pressable key={name} style={styles.button} onPress={() => void chooseSite(name)}>
              <Text style={styles.buttonText}>{name}</Text>
            </Pressable>
          ))}
          <Pressable style={styles.button} onPress={() => void chooseSite(pending.spoken)}>
            <Text style={styles.buttonText}>새 현장: {pending.spoken}</Text>
          </Pressable>
          <Pressable style={styles.button} onPress={cancelPending}>
            <Text style={styles.buttonText}>취소</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={styles.buttons}>
        <Pressable style={styles.button} onPress={pushToTalk} accessibilityRole="button">
          <Text style={styles.buttonText}>눌러서 말하기</Text>
        </Pressable>
        {status === 'standby' ? (
          <Pressable style={styles.button} onPress={resume} accessibilityRole="button">
            <Text style={styles.buttonText}>계속 듣기</Text>
          </Pressable>
        ) : null}
        <Pressable style={styles.button} onPress={() => setWakeDraft(wake)} accessibilityRole="button">
          <Text style={styles.buttonText}>호출어: {wake.enabled ? wake.word : '꺼짐'}</Text>
        </Pressable>
        <Pressable style={styles.button} onPress={onExit} accessibilityRole="button">
          <Text style={styles.buttonText}>음성 끄기</Text>
        </Pressable>
      </View>

      <Modal
        visible={wakeDraft !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setWakeDraft(null)}
      >
        <View style={styles.backdrop}>
          <View style={styles.dialog}>
            <View style={styles.row}>
              <Text style={styles.dialogTitle}>호출어 사용</Text>
              <Switch
                value={wakeDraft?.enabled ?? false}
                onValueChange={(enabled) => setWakeDraft((draft) => draft && { ...draft, enabled })}
              />
            </View>
            <TextInput
              style={styles.input}
              value={wakeDraft?.word ?? ''}
              onChangeText={(word) => setWakeDraft((draft) => draft && { ...draft, word })}
              maxLength={WAKE_WORD_MAX}
              placeholder={DEFAULT_WAKE_WORD}
              placeholderTextColor="#64748b"
            />
            <Text style={styles.hint}>
              켜면 「{wakeDraft?.word || DEFAULT_WAKE_WORD}야, 찍어」처럼 말해야 실행됩니다.
            </Text>
            <View style={styles.buttons}>
              <Pressable style={styles.button} onPress={() => setWakeDraft(null)}>
                <Text style={styles.buttonText}>취소</Text>
              </Pressable>
              <Pressable style={styles.button} onPress={() => void saveWake()}>
                <Text style={styles.buttonText}>저장</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    position: 'absolute',
    top: 40,
    left: 10,
    right: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(15, 23, 42, 0.86)',
    gap: 4,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  dotOn: { backgroundColor: '#ef4444' },
  dotOff: { backgroundColor: '#64748b' },
  status: { color: '#cbd5e1', fontSize: 13, fontWeight: '700' },
  site: { flex: 1, textAlign: 'right', color: '#fff', fontSize: 17, fontWeight: '800' },
  sub: { color: '#94a3b8', fontSize: 12 },
  message: { color: '#fde68a', fontSize: 15, fontWeight: '700' },
  photoBox: { gap: 6, alignItems: 'center' },
  photo: { width: '100%', height: 300 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  button: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#334155',
  },
  buttonText: { color: '#f8fafc', fontSize: 13, fontWeight: '700' },
  backdrop: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,0.6)' },
  dialog: { padding: 16, borderRadius: 12, backgroundColor: '#fff', gap: 10 },
  dialogTitle: { flex: 1, color: '#0f172a', fontSize: 16, fontWeight: '800' },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    color: '#0f172a',
  },
  hint: { color: '#475569', fontSize: 12 },
});
