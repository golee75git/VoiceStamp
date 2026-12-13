import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Platform } from 'react-native';
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from 'expo-speech-recognition';

export type VoiceSessionStatus = 'starting' | 'listening' | 'standby';

const LANG = 'ko-KR';
const RESTART_DELAY_MS = 400;
const QUICK_END_MS = 1500;
const MAX_FAILURES = 3;
const IDLE_STOP_MS = 5 * 60 * 1000;

/**
 * Checks that speech can run fully on the device. Android 12 and below would fall back to
 * the normal (possibly online) recognizer, so they are not allowed.
 */
export async function ensureVoiceCaptureReady(): Promise<boolean> {
  if (Platform.OS !== 'android' || Number(Platform.Version) < 33) {
    Alert.alert('음성 촬영', '음성 촬영 모드는 Android 13 이상에서 사용할 수 있습니다.');
    return false;
  }
  if (
    !ExpoSpeechRecognitionModule.isRecognitionAvailable() ||
    !ExpoSpeechRecognitionModule.supportsOnDeviceRecognition()
  ) {
    Alert.alert('음성 촬영', '이 기기는 기기 내 음성인식을 지원하지 않습니다.');
    return false;
  }
  const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
  if (!permission.granted) {
    Alert.alert('음성 촬영', '마이크 권한이 필요합니다.');
    return false;
  }

  let installed: string[] | null = null;
  try {
    installed = (await ExpoSpeechRecognitionModule.getSupportedLocales({})).installedLocales;
  } catch {
    // The list is advisory. Recognition itself stays on the device either way.
  }
  if (!installed || installed.some((locale) => locale.toLowerCase().startsWith('ko'))) {
    return true;
  }

  return new Promise<boolean>((resolve) => {
    Alert.alert(
      '음성 촬영',
      '기기에서 한국어 오프라인 인식 모델을 확인하지 못했습니다.',
      [
        { text: '취소', style: 'cancel', onPress: () => resolve(false) },
        {
          text: '모델 받기',
          onPress: () => {
            void ExpoSpeechRecognitionModule.androidTriggerOfflineModelDownload({
              locale: LANG,
            }).catch(() => Alert.alert('음성 촬영', '모델을 받을 수 없습니다.'));
            resolve(false);
          },
        },
        { text: '그래도 시작', onPress: () => resolve(true) },
      ],
      { cancelable: false },
    );
  });
}

type Options = {
  contextualStrings: string[];
  /** Final sentence. Return true when it was a command (keeps the session from idling out). */
  onUtterance: (text: string) => boolean;
};

export function useVoiceCaptureSession({ contextualStrings, onUtterance }: Options) {
  const [status, setStatus] = useState<VoiceSessionStatus>('starting');
  const [heard, setHeard] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const keepListeningRef = useRef(true);
  const activeRef = useRef(false);
  const startedAtRef = useRef(0);
  const gotResultRef = useRef(false);
  const failureRef = useRef(0);
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const contextRef = useRef(contextualStrings);
  contextRef.current = contextualStrings;
  const onUtteranceRef = useRef(onUtterance);
  onUtteranceRef.current = onUtterance;

  const clearRestart = useCallback(() => {
    if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
    restartTimerRef.current = null;
  }, []);

  const begin = useCallback(
    (continuous: boolean) => {
      clearRestart();
      if (activeRef.current || AppState.currentState !== 'active') return;
      activeRef.current = true;
      gotResultRef.current = false;
      startedAtRef.current = Date.now();
      setStatus('starting');
      try {
        ExpoSpeechRecognitionModule.start({
          lang: LANG,
          interimResults: true,
          continuous,
          requiresOnDeviceRecognition: true,
          contextualStrings: contextRef.current,
        });
      } catch {
        activeRef.current = false;
        keepListeningRef.current = false;
        setStatus('standby');
        setNotice('음성인식을 시작할 수 없습니다. 셔터 버튼을 사용해 주세요.');
      }
    },
    [clearRestart],
  );

  const halt = useCallback(
    (message: string | null) => {
      keepListeningRef.current = false;
      clearRestart();
      activeRef.current = false;
      ExpoSpeechRecognitionModule.abort();
      setStatus('standby');
      setNotice(message);
    },
    [clearRestart],
  );

  const armIdleStop = useCallback(() => {
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    idleTimerRef.current = setTimeout(() => {
      halt('5분 동안 명령이 없어 대기를 종료했습니다.');
    }, IDLE_STOP_MS);
  }, [halt]);

  useSpeechRecognitionEvent('start', () => {
    if (activeRef.current) setStatus('listening');
  });

  useSpeechRecognitionEvent('result', (event) => {
    if (!activeRef.current) return;
    const text = event.results[0]?.transcript?.trim() ?? '';
    if (!text) return;
    gotResultRef.current = true;
    setHeard(text);
    if (!event.isFinal) return;
    failureRef.current = 0;
    if (onUtteranceRef.current(text)) armIdleStop();
  });

  useSpeechRecognitionEvent('error', (event) => {
    if (!activeRef.current || event.error === 'aborted') return;
    if (
      event.error === 'not-allowed' ||
      event.error === 'service-not-allowed' ||
      event.error === 'language-not-supported'
    ) {
      halt(
        event.error === 'language-not-supported'
          ? '한국어 오프라인 모델이 없습니다. 셔터 버튼을 사용해 주세요.'
          : '마이크를 사용할 수 없습니다. 셔터 버튼을 사용해 주세요.',
      );
      return;
    }
    // Plain silence is not a failure.
    if (event.error !== 'no-speech' && event.error !== 'speech-timeout') {
      gotResultRef.current = false;
      startedAtRef.current = Date.now();
    }
  });

  useSpeechRecognitionEvent('end', () => {
    if (!activeRef.current) return;
    activeRef.current = false;
    if (!gotResultRef.current && Date.now() - startedAtRef.current < QUICK_END_MS) {
      failureRef.current += 1;
    }
    if (!keepListeningRef.current) {
      setStatus('standby');
      return;
    }
    if (failureRef.current >= MAX_FAILURES) {
      halt('인식이 불안정합니다. 「눌러서 말하기」를 사용해 주세요.');
      return;
    }
    restartTimerRef.current = setTimeout(() => begin(true), RESTART_DELAY_MS);
  });

  /** One sentence only. */
  const pushToTalk = useCallback(() => {
    halt(null);
    restartTimerRef.current = setTimeout(() => begin(false), RESTART_DELAY_MS);
  }, [begin, halt]);

  const resume = useCallback(() => {
    keepListeningRef.current = true;
    failureRef.current = 0;
    setNotice(null);
    armIdleStop();
    begin(true);
  }, [armIdleStop, begin]);

  useEffect(() => {
    // A moment later: the screen that just closed may still be stopping the recognizer.
    restartTimerRef.current = setTimeout(resume, RESTART_DELAY_MS);
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') {
        if (keepListeningRef.current) begin(true);
        return;
      }
      clearRestart();
      activeRef.current = false;
      ExpoSpeechRecognitionModule.abort();
      setStatus('standby');
    });
    return () => {
      subscription.remove();
      keepListeningRef.current = false;
      clearRestart();
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      activeRef.current = false;
      ExpoSpeechRecognitionModule.abort();
    };
  }, [begin, clearRestart, resume]);

  return { status, heard, notice, pushToTalk, resume };
}
