/**
 * Rule-based Korean voice command parser. No imports, no network, no AI.
 * A command runs only when the whole utterance matches, so ordinary talk is ignored.
 */
export type VoiceCommand =
  | { action: 'CAPTURE' }
  | { action: 'CAPTURE_WITH_SITE'; siteName: string }
  | { action: 'SET_SITE'; siteName: string }
  | { action: 'DESCRIPTION'; text: string }
  | { action: 'CATEGORY' }
  | { action: 'SHOW_LAST' }
  | { action: 'CLOSE_PHOTO' }
  | { action: 'END_SITE' }
  | { action: 'SHOW_SITE' }
  | { action: 'STOP' }
  | { action: 'CANCEL' }
  | { action: 'UNKNOWN' };

export function normalizeUtterance(raw: string): string {
  return raw
    .replace(/[.,!?~…"'。]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function compactText(text: string): string {
  return text.replace(/\s/g, '');
}

/** Returns the rest after the wake word, or null when the utterance does not start with it. */
export function stripWakeWord(text: string, wakeWord: string): string | null {
  const wake = compactText(wakeWord);
  if (!wake) return text;
  let matched = 0;
  let index = 0;
  while (index < text.length && matched < wake.length) {
    if (text[index] !== ' ') {
      if (text[index] !== wake[matched]) return null;
      matched += 1;
    }
    index += 1;
  }
  if (matched < wake.length) return null;
  return text.slice(index).replace(/^[야아](?=\s|$)/, '').trim();
}

export function parseConfirm(text: string): 'yes' | 'no' | null {
  const value = compactText(normalizeUtterance(text));
  if (/^(네|네네|예|응|어|맞아|맞아요|맞습니다|좋아|확인)$/.test(value)) return 'yes';
  if (/^(아니|아니오|아니요|아니야|취소|틀려|틀렸어)$/.test(value)) return 'no';
  return null;
}

const TAIL = '\\s*(?:해\\s*)?(?:줘|주세요)?$';
const SHOOT_AND = '^(?:사진\\s*(?:을\\s*)?)?(?:찍고|촬영하고|찍어서|촬영해서)\\s*';

const CAPTURE_WITH_SITE: RegExp[] = [
  new RegExp(`${SHOOT_AND}(.+?)\\s*(?:으로|로|에다|에)\\s*(?:저장|넣어|넣고|기록)${TAIL}`),
  /^(.+?)\s*(?:으로|로)\s*(?:촬영하고|찍고)\s*(?:저장|기록)\s*(?:해\s*)?(?:줘|주세요)?$/,
  /^(.+?)\s*(?:으로|로)\s*(?:사진\s*(?:을\s*)?)?(?:찍어|촬영해|촬영)\s*(?:줘|주세요)?$/,
];

const SET_SITE: RegExp[] = [
  new RegExp(`^(.+?)\\s*(?:으로|로)\\s*(?:설정|변경|바꿔|바꾸어)${TAIL}`),
  /^지금부터\s*(.+?)\s*(?:이야|야|입니다|이에요)$/,
  new RegExp(`^(.+?)\\s*현장\\s*(?:설정|변경)${TAIL}`),
  /^(.+?)\s*시작\s*(?:해\s*)?(?:줘|주세요|합니다)?$/,
];

/** Words that are not a site name on their own, e.g. 「촬영 시작」. */
const NOT_A_SITE = /^(사진|음성|음성촬영|촬영|녹음|인식|작업|공사|수업|회의|현장)$/;

function siteFrom(match: RegExpExecArray | null): string | null {
  if (!match) return null;
  const site = match[1].replace(/\s*현장$/, '').trim();
  const compact = compactText(site);
  if (compact.length < 2 || compact.length > 40 || NOT_A_SITE.test(compact)) return null;
  return site;
}

/** `text` must already be normalized with `normalizeUtterance`. */
export function parseVoiceCommand(text: string): VoiceCommand {
  const unknown: VoiceCommand = { action: 'UNKNOWN' };
  if (!text) return unknown;

  // Description first: words like 「촬영」 inside it must not take a photo.
  const into = /^(?:설명|메모|내용)\s*(?:에다가|에다|에)\s+(.+?)\s*(?:(?:이)?라고\s*)?(?:넣어|적어|써|추가해|입력해|기록해)\s*(?:줘|주세요)?$/.exec(text);
  if (into) return { action: 'DESCRIPTION', text: into[1].trim() };
  const description = /^(?:설명|메모|내용)\s*(?:추가|입력)\s*(.*)$/.exec(text);
  if (description) return { action: 'DESCRIPTION', text: description[1].trim() };

  const value = compactText(text);
  if (/(찍지(마|말)|촬영(하지)?(마|말))/.test(value) || /^취소(해|해줘|해주세요)?$/.test(value)) {
    return { action: 'CANCEL' };
  }
  if (/^음성(촬영|인식|명령)?(모드)?(종료|끝|꺼|꺼줘|그만)(해|해줘)?$/.test(value)) {
    return { action: 'STOP' };
  }
  if (/^현장(종료|끝|해제|마감)(해|해줘)?$/.test(value)) return { action: 'END_SITE' };
  if (/^(현재|지금)현장(이)?(뭐야|어디야|알려줘|알려주세요|확인)?$/.test(value)) {
    return { action: 'SHOW_SITE' };
  }
  if (
    /^(공사|작업|조치)(전|중|후)(으로)?(설정|기록)?(해|해줘)?$/.test(value) ||
    /^설치완료(로)?(기록|설정)?(해|해줘)?$/.test(value)
  ) {
    return { action: 'CATEGORY' };
  }
  if (
    /^(방금|방금전|조금전|좀전|아까|이전|직전|마지막)(에)?(찍은|찍었던)?(사진|것|거)(을|좀)?(보여|보여줘|보여주고|보여주세요|불러|불러줘|불러와|불러와줘|불러주세요|보기|확인)(해|해줘)?$/.test(value)
  ) {
    return { action: 'SHOW_LAST' };
  }
  if (/^(사진)?(닫아|닫아줘|닫아주세요|닫기|그만보기)$/.test(value)) return { action: 'CLOSE_PHOTO' };
  const verb = '(찍어|찍어줘|찍어주세요|찍어라|찰칵|촬영|촬영해|촬영해줘|촬영해주세요|촬영하자)';
  if (
    new RegExp(`^(사진(을)?)?((한장|하나)더(만)?)?(사진(을)?)?${verb}$`).test(value) ||
    /^(한장|하나)더(만)?(요)?$/.test(value)
  ) {
    return { action: 'CAPTURE' };
  }

  for (const pattern of CAPTURE_WITH_SITE) {
    const siteName = siteFrom(pattern.exec(text));
    if (siteName) return { action: 'CAPTURE_WITH_SITE', siteName };
  }
  for (const pattern of SET_SITE) {
    const siteName = siteFrom(pattern.exec(text));
    if (siteName) return { action: 'SET_SITE', siteName };
  }
  return unknown;
}
