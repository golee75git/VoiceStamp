import { useEffect, useRef, useState, useCallback, useLayoutEffect, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Dimensions,
  FlatList,
  InteractionManager,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { useSpeechInput } from '../hooks/useSpeechInput';
import { bindSaveSheetLeaveAsk } from '../services/saveSheetLeaveGate';
import { confirmAlert, showAlert } from '../utils/confirmAlert';
import { buildJoinAwareDefaultTitle } from '../services/projectImportedStamps';
import {
  extractStampGroupFromImagePath,
  formatDefaultStampTitle,
  formatStampGroupName,
  refreshStampGroupDate,
} from '../services/fileService';
import {
  getCurrentLocationSnapshot,
  getFastLocationSnapshot,
  getLocationSnapshotFromCoords,
  type LocationSnapshot,
} from '../services/locationService';
import {
  getCurrentSiteName,
  getSaveExtraSlotCount,
  setCurrentSiteName,
  setSaveExtraSlotCount,
  setLastCapturePlaceCache,
  setLastPlaceLabel,
  setTitleFieldLabel as writeTitleFieldLabel,
  setPlaceFieldLabel as writePlaceFieldLabel,
  setMemoFieldLabel as writeMemoFieldLabel,
  setExtra1FieldLabel as writeExtra1FieldLabel,
  setExtra2FieldLabel as writeExtra2FieldLabel,
  setExtra3FieldLabel as writeExtra3FieldLabel,
} from '../services/settingsService';
import type { CameraHand, CoordsLabelMode, StampTextLayout, StampTextSize, TextAlign, WatermarkStyle } from '../services/settingsService';
import {
  invalidateStampSaveModalLayoutCache,
  loadStampSaveModalLayoutSettings,
  peekStampSaveModalLayoutCache,
  type StampSaveModalLayoutSettings,
} from '../services/stampSaveModalLayoutCache';
import {
  applyStampFieldTemplate,
  getActiveFieldPlaceholders,
  getActiveStampFieldTemplateStatus,
  listStampFieldTemplatesForFilter,
  type FieldPlaceholders,
} from '../services/stampFieldTemplates';
import { fieldLabelsFromStamp } from '../services/fieldLabels';
import {
  prepareStampPreviewThumb,
  normalizeDisplayUri,
  saveStampsAsJpegToGallery,
  type CaptureStampForExport,
} from '../services/exportStampImage';
import { saveStamp, updateStamp } from '../services/saveStamp';
import { countFollowLinkChildren, resolveFollowRootId } from '../services/stampRepository';
import { listKnownStampGroupFolders } from '../services/stampFolderService';
import { moveStampsToTrash } from '../services/stampTrash';
import {
  FLOOR_OPTIONS,
  isFloorAllowedForLabels,
  isSchoolPlaceLabel,
  resolveStampFloor,
} from '../services/stampFloor';
import {
  getFloorDisplayMode,
  getFloorPickerMode,
  getLastFloor,
  getPrivacyBlurEnabled,
  getSaveSheetImageButton,
  getOcrTitleMemoEnabled,
  getQrCaptionEnabled,
  getMlkitSceneLabelEnabled,
  getSaveSlotSpeechEnabled,
  inputFontSizeForStampText,
  isGpsPlaceEnabled,
  setLastFloor,
  type FloorDisplayMode,
  type FloorPickerMode,
} from '../services/settingsService';
import type { Stamp } from '../types/stamp';
import type { StampFloor } from '../types/stamp';
import { StampSavePreview } from './StampSavePreview';
import { StampSaveZoomViewer } from './StampSaveZoomViewer';
import { VoiceInputField } from './VoiceInputField';
import {
  PHOTO_NOTE_PAD_MAX,
  dropPhotoNotePadItem,
  makePhotoNotePadItem,
  movePhotoNotePadItem,
  parsePhotoNotePad,
  serializePhotoNotePad,
  setPhotoNotePadBody,
  setPhotoNotePadStyle,
  type PhotoNotePadItem,
} from '../services/photoNotePad';
import { isPrivacyBlurSupported } from '../services/privacyBlurService';
import {
  isOcrTitleMemoSupported,
  recognizeTitleMemoFromImage,
} from '../services/ocrTitleMemoService';
import {
  extractHttpUrlsFromImage,
  isQrUrlExtractSupported,
  normalizeHttpUrl,
} from '../services/qrUrlExtractService';
import { checkQrUrlConnection } from '../services/qrUrlConnectCheckService';
import {
  isSceneLabelSupported,
  suggestSceneMemo,
} from '../services/sceneLabelService';
import { PrivacyBlurModal } from './PrivacyBlurModal';
import {
  SaveSlotSpeechSheet,
  type SaveSlotSpeechDraft,
} from './SaveSlotSpeechSheet';
import { VoiceSaveSheetBar } from './VoiceSaveSheetBar';
import type { SheetField, SheetFieldKey } from '../services/voiceCommandParser';
import { skinned } from '../services/skin';

/* STAMP_PREVIEW_ZOOM_BADGE: 스탬프 저장·수정 미리보기 확대/수정 안내. 되돌리: require·wrapper·styles·aria 문구 삭제 */
const zoomEditIcon = require('../../assets/zoom.png');

type SpeechTarget = 'title' | 'memo' | 'place' | 'extra1' | 'extra2' | 'extra3' | 'sourceUrl' | null;

type SpeechInsertSlice = { prefix: string; suffix: string };

type TextSelection = { start: number; end: number };

/** Empty draft for QR URL field so the user can continue typing after the scheme. */
const SOURCE_URL_PREFIX = 'https://';

function isBareSourceUrlPrefix(value: string): boolean {
  const trimmed = value.trim();
  return trimmed === '' || trimmed === SOURCE_URL_PREFIX || trimmed === 'http://';
}

function defaultSourceUrlDraft(existing?: string | null): string {
  const value = (existing ?? '').trim();
  return value || SOURCE_URL_PREFIX;
}

function textWithTrailingGap(text: string): { text: string; selection: TextSelection } {
  if (!text) {
    return { text: '', selection: { start: 0, end: 0 } };
  }
  const withGap = text.endsWith(' ') ? text : `${text} `;
  const pos = withGap.length;
  return { text: withGap, selection: { start: pos, end: pos } };
}

function prepareSpeechTarget(
  text: string,
  selection: TextSelection,
): { text: string; selection: TextSelection } {
  if (selection.start !== selection.end) {
    return { text, selection };
  }
  const atEnd = selection.start >= text.length;
  const untouched = text.length > 0 && selection.start === 0 && selection.end === 0;
  if (untouched || atEnd) {
    return textWithTrailingGap(text);
  }
  return { text, selection };
}

function applyTextSelection(
  selection: TextSelection,
  ref: { current: TextSelection },
  setSelection: (value: TextSelection) => void,
) {
  ref.current = selection;
  setSelection(selection);
  requestAnimationFrame(() => {
    setSelection({ start: selection.start, end: selection.end });
  });
}

function insertSpeechAtCursor(prefix: string, suffix: string, spoken: string): string {
  const trimmed = spoken.trim();
  if (!trimmed) {
    return prefix + suffix;
  }
  if (!prefix && !suffix) {
    return trimmed;
  }
  if (!suffix && prefix.length > 0 && !/\s$/.test(prefix)) {
    return `${prefix} ${trimmed}`;
  }
  return prefix + trimmed + suffix;
}

function speechSliceAtSelection(text: string, start: number, end: number): SpeechInsertSlice {
  const safeStart = Math.max(0, Math.min(start, text.length));
  const safeEnd = Math.max(safeStart, Math.min(end, text.length));
  return {
    prefix: text.slice(0, safeStart),
    suffix: text.slice(safeEnd),
  };
}

function applyStampSaveModalLayoutSettings(
  settings: StampSaveModalLayoutSettings,
  apply: {
    setTitleTextAlign: (value: TextAlign) => void;
    setMemoTextAlign: (value: TextAlign) => void;
    setCameraHand: (value: CameraHand) => void;
    setStampTextLayout: (value: StampTextLayout) => void;
    setStampTextSize: (value: StampTextSize) => void;
    setWatermarkStyle: (value: WatermarkStyle) => void;
    setShowDatetime: (value: boolean) => void;
    setShowFooterDatetime: (value: boolean) => void;
    setCoordsLabel: (value: CoordsLabelMode) => void;
    setFloorDisplayModeState: (value: FloorDisplayMode) => void;
    setOverlayOrgName: (value: string) => void;
    setOverlayFooterPhrase: (value: string) => void;
    setOverlayShowOrgName: (value: boolean) => void;
    setOverlayShowFooterPhrase: (value: boolean) => void;
    setTitleFieldLabel: (value: string) => void;
    setPlaceFieldLabel: (value: string) => void;
    setMemoFieldLabel: (value: string) => void;
    setExtra1FieldLabel: (value: string) => void;
    setExtra2FieldLabel: (value: string) => void;
    setExtra3FieldLabel: (value: string) => void;
  },
): void {
  apply.setTitleTextAlign(settings.titleTextAlign);
  apply.setMemoTextAlign(settings.memoTextAlign);
  apply.setCameraHand(settings.cameraHand);
  apply.setStampTextLayout(settings.stampTextLayout);
  apply.setStampTextSize(settings.stampTextSize);
  apply.setWatermarkStyle(settings.watermarkStyle);
  apply.setShowDatetime(settings.showDatetime);
  apply.setShowFooterDatetime(settings.showFooterDatetime);
  apply.setCoordsLabel(settings.coordsLabel);
  apply.setFloorDisplayModeState(settings.floorDisplayMode);
  apply.setOverlayOrgName(settings.overlayOrgName);
  apply.setOverlayFooterPhrase(settings.overlayFooterPhrase);
  apply.setOverlayShowOrgName(settings.overlayShowOrgName);
  apply.setOverlayShowFooterPhrase(settings.overlayShowFooterPhrase);
  apply.setTitleFieldLabel(settings.titleFieldLabel);
  apply.setPlaceFieldLabel(settings.placeFieldLabel);
  apply.setMemoFieldLabel(settings.memoFieldLabel);
  apply.setExtra1FieldLabel(settings.extra1FieldLabel);
  apply.setExtra2FieldLabel(settings.extra2FieldLabel);
  apply.setExtra3FieldLabel(settings.extra3FieldLabel);
}

type StampSaveModalProps = {
  visible: boolean;
  imageUri: string | null;
  stamp?: Stamp | null;
  /** When creating a follow-up stamp, seed fields from this parent (root preferred). */
  followUpParent?: Stamp | null;
  captureStampForExport?: CaptureStampForExport;
  prefetchedLocationSnapshot?: LocationSnapshot | null;
  locationPrefetchLoading?: boolean;
  /** 촬영 직후 prefetch가 끝났으면 모달에서 GPS·카카오 전체 조회를 반복하지 않습니다. */
  locationPrefetchFinished?: boolean;
  /**
   * false면 현재 기기 GPS·최근 캐시로 장소를 채우지 않습니다.
   * 앨범 사진 EXIF 좌표만 쓸 때 사용합니다. 기본 true.
   */
  allowLiveLocationFallback?: boolean;
  /** 앱 내 미리보기에서 잠근 http(s) QR. 저장 칸 초안. */
  capturedSourceUrl?: string | null;
  /** EXIF shutter instant for a new photo. Edits keep the stored stamp value. */
  shotAt?: number | null;
  onClose: () => void;
  onSaved: () => void;
  onTrashed?: (id: string) => void;
  onRequestFollowUp?: (mode: 'camera' | 'album') => void;
  onRequestCompare?: () => void;
  /** album = 갤러리, shot = 촬영. 기본 shot. */
  joinSendWay?: 'album' | 'shot';
  /** Opened by voice capture: fields, save, and cancel are spoken. */
  voice?: boolean;
  onStampPersisted?: (stampId: string) => void;
};

/* FOLLOW_TITLE_SEQ: 이음 초안은 처음 제목 유지·(이음 n)만 증가. 칸 수정 허용. 저장 시 재작성 없음. 되돌리: restore-follow-title-seq.bat */
const FOLLOW_TITLE_TAIL = /\s*\((이음|후속)(?:\s+\d+)?\)\s*$/;

function followUpTitleFromParent(parentTitle: string, seq: number): string {
  const n = Number.isFinite(seq) && seq >= 1 ? Math.floor(seq) : 1;
  const stripped = parentTitle.trim().replace(FOLLOW_TITLE_TAIL, '').trim();
  const base = stripped || '스탬프';
  return `${base} (이음 ${n})`;
}

const SAVE_KB_CLEAR_GAP = 12;

function SaveKbClearHost({
  id,
  hosts,
  children,
}: {
  id: string;
  hosts: { current: Record<string, View | null> };
  children: ReactNode;
}) {
  return (
    <View
      collapsable={false}
      ref={(node) => {
        hosts.current[id] = node;
      }}
    >
      {children}
    </View>
  );
}

function filledExtraSlotCount(extra1: string, extra2: string, extra3: string): number {
  if (extra3.trim()) {
    return 3;
  }
  if (extra2.trim()) {
    return 2;
  }
  if (extra1.trim()) {
    return 1;
  }
  return 0;
}

export function StampSaveModal({
  visible,
  imageUri,
  stamp = null,
  followUpParent = null,
  captureStampForExport,
  prefetchedLocationSnapshot = null,
  locationPrefetchLoading = false,
  locationPrefetchFinished = false,
  allowLiveLocationFallback = true,
  capturedSourceUrl = null,
  shotAt = null,
  onClose,
  onSaved,
  onTrashed,
  onRequestFollowUp,
  onRequestCompare,
  joinSendWay = 'shot',
  voice = false,
  onStampPersisted,
}: StampSaveModalProps) {
  const [voiceTarget, setVoiceTarget] = useState<SheetFieldKey | null>(null);
  const isEdit = stamp != null;
  const isFollowUpCreate = !isEdit && followUpParent != null;
  const [siteName, setSiteName] = useState('');
  const [groupName, setGroupName] = useState('');
  const [title, setTitle] = useState('');
  const [memo, setMemo] = useState('');
  const [extra1, setExtra1] = useState('');
  const [extra2, setExtra2] = useState('');
  const [extra3, setExtra3] = useState('');
  const [photoNoteItems, setPhotoNoteItems] = useState<PhotoNotePadItem[]>([]);
  const [photoNoteDragLock, setPhotoNoteDragLock] = useState(false);
  const [photoMagnifyLock, setPhotoMagnifyLock] = useState(false);
  const [sourceUrl, setSourceUrl] = useState(SOURCE_URL_PREFIX);
  const [saving, setSaving] = useState(false);
  const [saveIntent, setSaveIntent] = useState<'app' | 'image'>('app');
  const [locationLoading, setLocationLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [speechTarget, setSpeechTarget] = useState<SpeechTarget>(null);
  const [titleSelection, setTitleSelection] = useState<TextSelection>({ start: 0, end: 0 });
  const [placeSelection, setPlaceSelection] = useState<TextSelection>({ start: 0, end: 0 });
  const [memoSelection, setMemoSelection] = useState<TextSelection>({ start: 0, end: 0 });
  const [extra1Selection, setExtra1Selection] = useState<TextSelection>({ start: 0, end: 0 });
  const [extra2Selection, setExtra2Selection] = useState<TextSelection>({ start: 0, end: 0 });
  const [extra3Selection, setExtra3Selection] = useState<TextSelection>({ start: 0, end: 0 });
  const [sourceUrlSelection, setSourceUrlSelection] = useState<TextSelection>({
    start: SOURCE_URL_PREFIX.length,
    end: SOURCE_URL_PREFIX.length,
  });
  const [titleTextAlign, setTitleTextAlign] = useState<TextAlign>('left');
  const [memoTextAlign, setMemoTextAlign] = useState<TextAlign>('left');
  const [stampTextLayout, setStampTextLayout] = useState<StampTextLayout>('caption');
  const [stampTextSize, setStampTextSize] = useState<StampTextSize>('medium');
  const [watermarkStyle, setWatermarkStyle] = useState<WatermarkStyle>('solid_dark');
  const [coordsLabel, setCoordsLabel] = useState<CoordsLabelMode>('off');
  const [overlayOrgName, setOverlayOrgName] = useState('');
  const [overlayFooterPhrase, setOverlayFooterPhrase] = useState('');
  const [overlayShowOrgName, setOverlayShowOrgName] = useState(true);
  const [overlayShowFooterPhrase, setOverlayShowFooterPhrase] = useState(true);
  const [titleFieldLabel, setTitleFieldLabel] = useState('제목');
  const [placeFieldLabel, setPlaceFieldLabel] = useState('장소');
  const [memoFieldLabel, setMemoFieldLabel] = useState('메모');
  const [extra1FieldLabel, setExtra1FieldLabel] = useState('추가1');
  const [extra2FieldLabel, setExtra2FieldLabel] = useState('추가2');
  const [extra3FieldLabel, setExtra3FieldLabel] = useState('추가3');
  const [extraSlotCount, setExtraSlotCount] = useState(0);
  const preferredExtraSlotsRef = useRef(0);
  const extraSlotGenRef = useRef(0);
  const [fieldPlaceholders, setFieldPlaceholders] = useState<FieldPlaceholders>({
    title: '',
    place: '',
    memo: '',
    extra1: '',
    extra2: '',
    extra3: '',
  });
  const [showDatetime, setShowDatetime] = useState(true);
  const [showFooterDatetime, setShowFooterDatetime] = useState(true);
  const [captureCoords, setCaptureCoords] = useState<{ latitude: number; longitude: number } | null>(
    null,
  );
  const [floor, setFloor] = useState<StampFloor | null>(null);
  const [placeLabel, setPlaceLabel] = useState<string | null>(null);
  const [locationLookupEnabled, setLocationLookupEnabled] = useState(true);
  const [floorPickerMode, setFloorPickerModeState] = useState<FloorPickerMode>('school_only');
  const [floorDisplayMode, setFloorDisplayModeState] = useState<FloorDisplayMode>('suffix');
  const [cameraHand, setCameraHand] = useState<CameraHand>('right');
  const [imageViewerVisible, setImageViewerVisible] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [folderPickerVisible, setFolderPickerVisible] = useState(false);
  const [folderOptions, setFolderOptions] = useState<string[]>([]);
  const [folderOptionsLoading, setFolderOptionsLoading] = useState(false);
  const [workingImageUri, setWorkingImageUri] = useState<string | null>(null);
  const [previewThumbUri, setPreviewThumbUri] = useState<string | null>(null);
  const [saveSheetImageButton, setSaveSheetImageButton] = useState(false);
  const [privacyBlurEnabled, setPrivacyBlurEnabled] = useState(false);
  const [ocrTitleMemoEnabled, setOcrTitleMemoEnabled] = useState(false);
  const [qrCaptionEnabled, setQrCaptionEnabled] = useState(false);
  const [ocrBusy, setOcrBusy] = useState(false);
  const [qrBusy, setQrBusy] = useState(false);
  const [urlCheckBusy, setUrlCheckBusy] = useState(false);
  const [mlkitSceneLabelEnabled, setMlkitSceneLabelEnabled] = useState(false);
  const [sceneAnalyzing, setSceneAnalyzing] = useState(false);
  const [saveSlotSpeechEnabled, setSaveSlotSpeechEnabled] = useState(false);
  const [slotSpeechOpen, setSlotSpeechOpen] = useState(false);
  const [privacyModalOpen, setPrivacyModalOpen] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
  const [selectedTemplateName, setSelectedTemplateName] = useState('유형 선택');
  /** Non-null when this device is joined to a collect project (upload after save). */
  const [collectJoinName, setCollectJoinName] = useState<string | null>(null);
  const [collectJoinId, setCollectJoinId] = useState<string | null>(null);
  const [joinPickerVisible, setJoinPickerVisible] = useState(false);
  const [joinPickerLoading, setJoinPickerLoading] = useState(false);
  const [joinPickerOptions, setJoinPickerOptions] = useState<
    Array<{ projectId: string; name: string; uploadCode: string; mark: string }>
  >([]);
  const [joinSwitchBusy, setJoinSwitchBusy] = useState(false);
  const [templatePickerVisible, setTemplatePickerVisible] = useState(false);
  const [templatePickerOptions, setTemplatePickerOptions] = useState<
    Array<{ id: string; name: string }>
  >([]);
  const [templatePickerLoading, setTemplatePickerLoading] = useState(false);
  const speechTargetRef = useRef<SpeechTarget>(null);
  const speechInsertRef = useRef<{
    title: SpeechInsertSlice;
    memo: SpeechInsertSlice;
    place: SpeechInsertSlice;
    extra1: SpeechInsertSlice;
    extra2: SpeechInsertSlice;
    extra3: SpeechInsertSlice;
    sourceUrl: SpeechInsertSlice;
  }>({
    title: { prefix: '', suffix: '' },
    memo: { prefix: '', suffix: '' },
    place: { prefix: '', suffix: '' },
    extra1: { prefix: '', suffix: '' },
    extra2: { prefix: '', suffix: '' },
    extra3: { prefix: '', suffix: '' },
    sourceUrl: { prefix: SOURCE_URL_PREFIX, suffix: '' },
  });
  const titleSelectionRef = useRef({ start: 0, end: 0 });
  const memoSelectionRef = useRef({ start: 0, end: 0 });
  const placeSelectionRef = useRef({ start: 0, end: 0 });
  const extra1SelectionRef = useRef({ start: 0, end: 0 });
  const extra2SelectionRef = useRef({ start: 0, end: 0 });
  const extra3SelectionRef = useRef({ start: 0, end: 0 });
  const sourceUrlSelectionRef = useRef({
    start: SOURCE_URL_PREFIX.length,
    end: SOURCE_URL_PREFIX.length,
  });
  const titleTouchedRef = useRef(false);
  const memoTouchedRef = useRef(false);
  const placeTouchedRef = useRef(false);
  const siteNameTouchedRef = useRef(false);
  const floorTouchedRef = useRef(false);
  const lastFloorRef = useRef<StampFloor | null>(null);
  const captureCoordsRef = useRef<{ latitude: number; longitude: number } | null>(null);
  const originalCameraUriRef = useRef<string | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  const slotSpeechOpenedRef = useRef(false);
  const saveSheetBackLockRef = useRef(false);
  const saveSheetKbInsetRef = useRef(0);
  const saveSheetScrollYRef = useRef(0);
  const saveSheetRaiseHostRef = useRef<View | null>(null);
  const saveSheetFooterRef = useRef<View>(null);
  const saveFieldHostRefs = useRef<Record<string, View | null>>({});
  const [saveSheetKbInset, setSaveSheetKbInset] = useState(0);

  const runSaveFieldRaise = useCallback(() => {
    const host = saveSheetRaiseHostRef.current;
    const kb = saveSheetKbInsetRef.current;
    if (!host || kb <= 0) {
      return;
    }
    const winH = Dimensions.get('window').height;
    const kbTop = winH - kb;
    const applyLift = (obstacleTop: number) => {
      host.measureInWindow((_x, y, _w, h) => {
        const need = y + h + SAVE_KB_CLEAR_GAP - obstacleTop;
        if (need > 0) {
          scrollRef.current?.scrollTo({
            y: Math.max(0, saveSheetScrollYRef.current + need),
            animated: true,
          });
        }
      });
    };
    const footer = saveSheetFooterRef.current;
    if (footer) {
      footer.measureInWindow((_x, fy) => {
        applyLift(Math.min(fy, kbTop));
      });
    } else {
      applyLift(kbTop);
    }
  }, []);

  const openSaveFieldKbClear = useCallback(
    (id: string) => {
      saveSheetRaiseHostRef.current = saveFieldHostRefs.current[id] ?? null;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          runSaveFieldRaise();
        });
      });
    },
    [runSaveFieldRaise],
  );

  useEffect(() => {
    if (!visible) {
      saveSheetKbInsetRef.current = 0;
      setSaveSheetKbInset(0);
      saveSheetRaiseHostRef.current = null;
      return;
    }
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvt, (e) => {
      const h = e.endCoordinates?.height ?? 0;
      saveSheetKbInsetRef.current = h;
      setSaveSheetKbInset(h);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          runSaveFieldRaise();
        });
      });
    });
    const hideSub = Keyboard.addListener(hideEvt, () => {
      saveSheetKbInsetRef.current = 0;
      setSaveSheetKbInset(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [visible, runSaveFieldRaise]);

  useEffect(() => {
    speechTargetRef.current = speechTarget;
  }, [speechTarget]);

  const handleListeningEnd = useCallback(() => {
    setSpeechTarget(null);
  }, []);

  const { listening, available, start, stop } = useSpeechInput({
    onResult: (text, isFinal) => {
      const target = speechTargetRef.current;
      if (target === 'title') {
        const { prefix, suffix } = speechInsertRef.current.title;
        const merged = insertSpeechAtCursor(prefix, suffix, text);
        if (isFinal) {
          const { text: withGap, selection } = textWithTrailingGap(merged);
          setTitle(withGap);
          applyTextSelection(selection, titleSelectionRef, setTitleSelection);
        } else {
          setTitle(merged);
        }
      } else if (target === 'memo') {
        memoTouchedRef.current = true;
        const { prefix, suffix } = speechInsertRef.current.memo;
        const merged = insertSpeechAtCursor(prefix, suffix, text);
        if (isFinal) {
          const { text: withGap, selection } = textWithTrailingGap(merged);
          setMemo(withGap);
          applyTextSelection(selection, memoSelectionRef, setMemoSelection);
        } else {
          setMemo(merged);
        }
      } else if (target === 'place') {
        const { prefix, suffix } = speechInsertRef.current.place;
        const merged = insertSpeechAtCursor(prefix, suffix, text);
        placeTouchedRef.current = true;
        if (isFinal) {
          const { text: withGap, selection } = textWithTrailingGap(merged);
          setPlaceLabel(withGap.trim() ? withGap : null);
          applyTextSelection(selection, placeSelectionRef, setPlaceSelection);
        } else {
          setPlaceLabel(merged.trim() ? merged : null);
        }
      } else if (target === 'extra1') {
        const { prefix, suffix } = speechInsertRef.current.extra1;
        const merged = insertSpeechAtCursor(prefix, suffix, text);
        if (isFinal) {
          const { text: withGap, selection } = textWithTrailingGap(merged);
          setExtra1(withGap);
          applyTextSelection(selection, extra1SelectionRef, setExtra1Selection);
        } else {
          setExtra1(merged);
        }
      } else if (target === 'extra2') {
        const { prefix, suffix } = speechInsertRef.current.extra2;
        const merged = insertSpeechAtCursor(prefix, suffix, text);
        if (isFinal) {
          const { text: withGap, selection } = textWithTrailingGap(merged);
          setExtra2(withGap);
          applyTextSelection(selection, extra2SelectionRef, setExtra2Selection);
        } else {
          setExtra2(merged);
        }
      } else if (target === 'extra3') {
        const { prefix, suffix } = speechInsertRef.current.extra3;
        const merged = insertSpeechAtCursor(prefix, suffix, text);
        if (isFinal) {
          const { text: withGap, selection } = textWithTrailingGap(merged);
          setExtra3(withGap);
          applyTextSelection(selection, extra3SelectionRef, setExtra3Selection);
        } else {
          setExtra3(merged);
        }
      } else if (target === 'sourceUrl') {
        const { prefix, suffix } = speechInsertRef.current.sourceUrl;
        const merged = insertSpeechAtCursor(prefix, suffix, text);
        // No trailing gap — URL must stay contiguous.
        const next = isFinal ? merged.trim() : merged;
        setSourceUrl(next);
        if (isFinal) {
          const pos = next.length;
          applyTextSelection({ start: pos, end: pos }, sourceUrlSelectionRef, setSourceUrlSelection);
        }
      }
      if (isFinal) {
        setSpeechTarget(null);
      }
    },
    onListeningEnd: handleListeningEnd,
  });

  const stopRef = useRef(stop);
  stopRef.current = stop;

  useLayoutEffect(() => {
    if (!visible) {
      return;
    }

    const apply = {
      setTitleTextAlign,
      setMemoTextAlign,
      setCameraHand,
      setStampTextLayout,
      setStampTextSize,
      setWatermarkStyle,
      setShowDatetime,
      setShowFooterDatetime,
      setCoordsLabel,
      setFloorDisplayModeState,
      setOverlayOrgName,
      setOverlayFooterPhrase,
      setOverlayShowOrgName,
      setOverlayShowFooterPhrase,
      setTitleFieldLabel,
      setPlaceFieldLabel,
      setMemoFieldLabel,
      setExtra1FieldLabel,
      setExtra2FieldLabel,
      setExtra3FieldLabel,
    };

    const cached = peekStampSaveModalLayoutCache();
    if (cached) {
      applyStampSaveModalLayoutSettings(cached, apply);
    }
    if (!stamp) {
      setFieldPlaceholders(getActiveFieldPlaceholders());
    }

    let cancelled = false;
    void loadStampSaveModalLayoutSettings().then((settings) => {
      if (cancelled) {
        return;
      }
      applyStampSaveModalLayoutSettings(settings, apply);
      if (stamp) {
        const snap = fieldLabelsFromStamp(stamp);
        setTitleFieldLabel(snap.titleFieldLabel);
        setPlaceFieldLabel(snap.placeFieldLabel);
        setMemoFieldLabel(snap.memoFieldLabel);
        setExtra1FieldLabel(snap.extra1FieldLabel);
        setExtra2FieldLabel(snap.extra2FieldLabel);
        setExtra3FieldLabel(snap.extra3FieldLabel);
        setFieldPlaceholders({
          title: '',
          place: '',
          memo: '',
          extra1: '',
          extra2: '',
          extra3: '',
        });
      } else {
        setFieldPlaceholders(getActiveFieldPlaceholders());
      }
    });

    return () => {
      cancelled = true;
    };
  }, [visible, stamp?.id]);

  useEffect(() => {
    if (visible) {
      return;
    }
    setSiteName('');
    setGroupName('');
    setTitle('');
    setMemo('');
    setExtra1('');
    setExtra2('');
    setExtra3('');
    setPhotoNoteItems([]);
    setPhotoNoteDragLock(false);
    setSourceUrl(SOURCE_URL_PREFIX);
    setSaving(false);
    setLocationLoading(false);
    setError(null);
    setSpeechTarget(null);
    setSlotSpeechOpen(false);
    slotSpeechOpenedRef.current = false;
    setTitleSelection({ start: 0, end: 0 });
    setPlaceSelection({ start: 0, end: 0 });
    setMemoSelection({ start: 0, end: 0 });
    setExtra1Selection({ start: 0, end: 0 });
    setExtra2Selection({ start: 0, end: 0 });
    setExtra3Selection({ start: 0, end: 0 });
    setSourceUrlSelection({ start: SOURCE_URL_PREFIX.length, end: SOURCE_URL_PREFIX.length });
    titleSelectionRef.current = { start: 0, end: 0 };
    placeSelectionRef.current = { start: 0, end: 0 };
    memoSelectionRef.current = { start: 0, end: 0 };
    extra1SelectionRef.current = { start: 0, end: 0 };
    extra2SelectionRef.current = { start: 0, end: 0 };
    extra3SelectionRef.current = { start: 0, end: 0 };
    sourceUrlSelectionRef.current = {
      start: SOURCE_URL_PREFIX.length,
      end: SOURCE_URL_PREFIX.length,
    };
    setImageViewerVisible(false);
    setFolderPickerVisible(false);
    setFolderOptions([]);
    setFolderOptionsLoading(false);
    setDeleting(false);
    titleTouchedRef.current = false;
    memoTouchedRef.current = false;
    placeTouchedRef.current = false;
    siteNameTouchedRef.current = false;
    floorTouchedRef.current = false;
    lastFloorRef.current = null;
    captureCoordsRef.current = null;
    originalCameraUriRef.current = null;
    setWorkingImageUri(null);
    setPreviewThumbUri(null);
    setPrivacyModalOpen(false);
    setSelectedTemplateId(null);
    setSelectedTemplateName('유형 선택');
    setCollectJoinName(null);
    setCollectJoinId(null);
    setJoinPickerVisible(false);
    setJoinPickerOptions([]);
    setJoinPickerLoading(false);
    setJoinSwitchBusy(false);
    setTemplatePickerVisible(false);
    setTemplatePickerOptions([]);
    setTemplatePickerLoading(false);
    setSceneAnalyzing(false);
    setCaptureCoords(null);
    setFloor(null);
    setPlaceLabel(null);
    stopRef.current();
  }, [visible]);

  useEffect(() => {
    if (!visible || !stamp) {
      return;
    }
    setTitle(stamp.title);
    setMemo(stamp.memo);
    setExtra1(stamp.extra1 ?? '');
    setExtra2(stamp.extra2 ?? '');
    setExtra3(stamp.extra3 ?? '');
    setPhotoNoteItems(parsePhotoNotePad(stamp.photoNotePad));
    setSourceUrl(defaultSourceUrlDraft(stamp.sourceUrl));
    const draftPos = defaultSourceUrlDraft(stamp.sourceUrl).length;
    setSourceUrlSelection({ start: draftPos, end: draftPos });
    sourceUrlSelectionRef.current = { start: draftPos, end: draftPos };
    setFloor(stamp.floor ?? null);
    setPlaceLabel(stamp.placeLabel ?? null);
    setGroupName(extractStampGroupFromImagePath(stamp.imagePath) ?? '');
    const snap = fieldLabelsFromStamp(stamp);
    setTitleFieldLabel(snap.titleFieldLabel);
    setPlaceFieldLabel(snap.placeFieldLabel);
    setMemoFieldLabel(snap.memoFieldLabel);
    setExtra1FieldLabel(snap.extra1FieldLabel);
    setExtra2FieldLabel(snap.extra2FieldLabel);
    setExtra3FieldLabel(snap.extra3FieldLabel);
    titleTouchedRef.current = true;
    memoTouchedRef.current = true;
    placeTouchedRef.current = true;
    floorTouchedRef.current = Boolean(stamp.floor);
  }, [visible, stamp?.id]);

  useEffect(() => {
    if (!visible || !imageUri) {
      return;
    }
    setWorkingImageUri(imageUri);
    if (!isEdit) {
      originalCameraUriRef.current = imageUri;
    }
  }, [visible, imageUri, isEdit]);

  useEffect(() => {
    if (!visible) {
      return;
    }
    let cancelled = false;
    void Promise.all([
      getSaveSheetImageButton(),
      getPrivacyBlurEnabled(),
      getOcrTitleMemoEnabled(),
      getQrCaptionEnabled(),
      getMlkitSceneLabelEnabled(),
      getSaveSlotSpeechEnabled(),
    ]).then(([imageButton, blurEnabled, ocrEnabled, qrEnabled, sceneEnabled, slotSpeech]) => {
      if (!cancelled) {
        setSaveSheetImageButton(imageButton);
        setPrivacyBlurEnabled(blurEnabled);
        setOcrTitleMemoEnabled(ocrEnabled);
        setQrCaptionEnabled(qrEnabled);
        setMlkitSceneLabelEnabled(sceneEnabled);
        setSaveSlotSpeechEnabled(slotSpeech);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [visible]);

  useEffect(() => {
    if (!visible) {
      slotSpeechOpenedRef.current = false;
      setSlotSpeechOpen(false);
      return;
    }
    if (voice || isEdit || isFollowUpCreate || Platform.OS === 'web' || !saveSlotSpeechEnabled || !available) {
      return;
    }
    if (slotSpeechOpenedRef.current) {
      return;
    }
    slotSpeechOpenedRef.current = true;
    const timer = setTimeout(() => {
      stop();
      setSpeechTarget(null);
      setSlotSpeechOpen(true);
    }, 450);
    return () => {
      clearTimeout(timer);
    };
  }, [visible, voice, isEdit, isFollowUpCreate, saveSlotSpeechEnabled, available, stop]);

  useEffect(() => {
    if (!visible || !followUpParent || isEdit) {
      return;
    }
    let cancelled = false;
    const parentTitle = followUpParent.title;
    titleTouchedRef.current = true;
    placeTouchedRef.current = true;
    floorTouchedRef.current = Boolean(followUpParent.floor);
    const titleSeed = followUpTitleFromParent(parentTitle, 1);
    setTitle(titleSeed);
    setMemo('');
    setExtra1(followUpParent.extra1 ?? '');
    setExtra2(followUpParent.extra2 ?? '');
    setExtra3(followUpParent.extra3 ?? '');
    setSourceUrl(defaultSourceUrlDraft(followUpParent.sourceUrl));
    const draftPos = defaultSourceUrlDraft(followUpParent.sourceUrl).length;
    setSourceUrlSelection({ start: draftPos, end: draftPos });
    sourceUrlSelectionRef.current = { start: draftPos, end: draftPos };
    setFloor(followUpParent.floor ?? null);
    setPlaceLabel(followUpParent.placeLabel ?? null);
    const labels = fieldLabelsFromStamp(followUpParent);
    setTitleFieldLabel(labels.titleFieldLabel);
    setPlaceFieldLabel(labels.placeFieldLabel);
    setMemoFieldLabel(labels.memoFieldLabel);
    setExtra1FieldLabel(labels.extra1FieldLabel);
    setExtra2FieldLabel(labels.extra2FieldLabel);
    setExtra3FieldLabel(labels.extra3FieldLabel);
    void (async () => {
      try {
        const childCount = await countFollowLinkChildren(resolveFollowRootId(followUpParent));
        if (cancelled) {
          return;
        }
        setTitle((current) => {
          const next = followUpTitleFromParent(parentTitle, childCount + 1);
          return current === titleSeed || current === next ? next : current;
        });
      } catch {
        if (!cancelled) {
          setTitle((current) =>
            current === titleSeed ? followUpTitleFromParent(parentTitle, 1) : current,
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [visible, isEdit, followUpParent?.id]);

  useLayoutEffect(() => {
    if (!visible) {
      return;
    }
    const filled = filledExtraSlotCount(
      stamp?.extra1 ?? followUpParent?.extra1 ?? '',
      stamp?.extra2 ?? followUpParent?.extra2 ?? '',
      stamp?.extra3 ?? followUpParent?.extra3 ?? '',
    );
    const genAtStart = extraSlotGenRef.current;
    setExtraSlotCount(Math.max(preferredExtraSlotsRef.current, filled));
    let cancelled = false;
    void getSaveExtraSlotCount().then((preferred) => {
      if (cancelled || extraSlotGenRef.current !== genAtStart) {
        return;
      }
      preferredExtraSlotsRef.current = preferred;
      setExtraSlotCount(Math.max(preferred, filled));
    });
    return () => {
      cancelled = true;
    };
  }, [visible, stamp?.id, followUpParent?.id]);

  useEffect(() => {
    if (!visible || isEdit || followUpParent) {
      return;
    }
    const draft = defaultSourceUrlDraft(capturedSourceUrl);
    setSourceUrl(draft);
    const draftPos = draft.length;
    setSourceUrlSelection({ start: draftPos, end: draftPos });
    sourceUrlSelectionRef.current = { start: draftPos, end: draftPos };
  }, [visible, isEdit, followUpParent, capturedSourceUrl]);

  useEffect(() => {
    if (!slotSpeechOpen) {
      return;
    }
    setTemplatePickerLoading(true);
    void listStampFieldTemplatesForFilter()
      .then((list) => setTemplatePickerOptions(list))
      .catch(() => setTemplatePickerOptions([]))
      .finally(() => setTemplatePickerLoading(false));
  }, [slotSpeechOpen]);

  const handleSlotSpeechCommit = useCallback((parts: SaveSlotSpeechDraft) => {
    const titleText = parts.title.trim();
    if (titleText) {
      titleTouchedRef.current = true;
      const { text: withGap, selection } = textWithTrailingGap(titleText);
      setTitle(withGap);
      applyTextSelection(selection, titleSelectionRef, setTitleSelection);
    }
    const placeText = parts.place.trim();
    if (placeText) {
      placeTouchedRef.current = true;
      const { text: withGap, selection } = textWithTrailingGap(placeText);
      setPlaceLabel(withGap.trim() ? withGap : null);
      applyTextSelection(selection, placeSelectionRef, setPlaceSelection);
    }
    const memoText = parts.memo.trim();
    if (memoText) {
      memoTouchedRef.current = true;
      const { text: withGap, selection } = textWithTrailingGap(memoText);
      setMemo(withGap);
      applyTextSelection(selection, memoSelectionRef, setMemoSelection);
    }
    setSlotSpeechOpen(false);
  }, []);

  useEffect(() => {
    if (!visible) {
      setCollectJoinName(null);
      setCollectJoinId(null);
      setJoinPickerVisible(false);
      setJoinPickerOptions([]);
      setJoinPickerLoading(false);
      setJoinSwitchBusy(false);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const { getProjectJoin } = await import('../services/projectCollectSettings');
        const join = await getProjectJoin();
        if (cancelled) return;
        const label = join?.name?.trim() || null;
        setCollectJoinName(label);
        setCollectJoinId(join?.projectId?.trim() || null);
      } catch {
        if (!cancelled) {
          setCollectJoinName(null);
          setCollectJoinId(null);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [visible]);

  const openJoinPicker = useCallback(() => {
    if (!collectJoinName || joinSwitchBusy || saving) return;
    setJoinPickerLoading(true);
    void import('../services/projectCollectSettings')
      .then(({ listJoinedProjectHistory }) => listJoinedProjectHistory())
      .then((list) => {
        const rows = (list || [])
          .map((item) => ({
            projectId: String(item.projectId || '').trim(),
            name: String(item.name || '').trim() || String(item.projectId || '').trim(),
            uploadCode: String(item.uploadCode || '').trim(),
            mark: String(item.mark || '').trim(),
          }))
          .filter((item) => item.projectId && item.uploadCode);
        const others = rows.filter((item) => item.projectId !== collectJoinId);
        if (others.length === 0) {
          setJoinPickerOptions([]);
          Alert.alert('사업 연결', '변경할 다른 참여 사업이 없습니다.');
          return;
        }
        setJoinPickerOptions(rows);
        setJoinPickerVisible(true);
      })
      .catch(() => {
        setJoinPickerOptions([]);
        Alert.alert('사업 연결', '참여 이력을 불러오지 못했습니다.');
      })
      .finally(() => setJoinPickerLoading(false));
  }, [collectJoinId, collectJoinName, joinSwitchBusy, saving]);

  const applyJoinSwitch = useCallback(
    (item: { projectId: string; name: string; uploadCode: string; mark: string }) => {
      void (async () => {
        setJoinSwitchBusy(true);
        try {
          const { setProjectCollectEnabled, setProjectJoin } = await import(
            '../services/projectCollectSettings'
          );
          await setProjectCollectEnabled(true);
          await setProjectJoin({
            projectId: item.projectId,
            name: item.name,
            uploadCode: item.uploadCode,
            mark: item.mark,
          });
          setCollectJoinName(item.name);
          setCollectJoinId(item.projectId);
          setJoinPickerVisible(false);
          Alert.alert('연결되었습니다', `${item.name}에 다시 연결했습니다. 이후 저장분이 올라갑니다.`);
        } catch (e) {
          Alert.alert('사업 연결', e instanceof Error ? e.message : '연결에 실패했습니다.');
        } finally {
          setJoinSwitchBusy(false);
        }
      })();
    },
    [],
  );

  const handleSelectJoinProject = useCallback(
    (item: { projectId: string; name: string; uploadCode: string; mark: string }) => {
      if (joinSwitchBusy) return;
      if (item.projectId === collectJoinId) {
        setJoinPickerVisible(false);
        return;
      }
      const currentLabel = collectJoinName || '현재 사업';
      Alert.alert(
        '사업 연결',
        `지금 ${currentLabel}에 연결되어 있습니다. ${item.name}로 바꿀까요?`,
        [
          { text: '유지', style: 'cancel' },
          { text: '바꾸기', onPress: () => applyJoinSwitch(item) },
        ],
      );
    },
    [applyJoinSwitch, collectJoinId, collectJoinName, joinSwitchBusy],
  );

  useEffect(() => {
    if (!visible) {
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const [list, status] = await Promise.all([
          listStampFieldTemplatesForFilter(),
          getActiveStampFieldTemplateStatus(),
        ]);
        if (cancelled) {
          return;
        }
        setTemplatePickerOptions(list);
        const stampTypeId = stamp?.templateId?.trim() || followUpParent?.templateId?.trim() || null;
        if (stampTypeId) {
          const named = list.find((item) => item.id === stampTypeId)?.name;
          setSelectedTemplateId(stampTypeId);
          setSelectedTemplateName(named ?? '저장 유형');
          return;
        }
        if (followUpParent) {
          setSelectedTemplateId(null);
          setSelectedTemplateName('유형 선택');
          return;
        }
        if (status.kind !== 'none' && status.templateId) {
          setSelectedTemplateId(status.templateId);
          setSelectedTemplateName(
            (status.name ?? '').trim() ||
              list.find((item) => item.id === status.templateId)?.name ||
              '저장 유형',
          );
          return;
        }
        setSelectedTemplateId(null);
        setSelectedTemplateName('유형 선택');
      } catch {
        if (!cancelled) {
          setTemplatePickerOptions([]);
          setSelectedTemplateId(null);
          setSelectedTemplateName('유형 선택');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [visible, stamp?.id, stamp?.templateId, followUpParent?.id, followUpParent?.templateId]);

  const openTemplatePicker = useCallback(() => {
    if (saving) {
      return;
    }
    setTemplatePickerVisible(true);
    setTemplatePickerLoading(true);
    void listStampFieldTemplatesForFilter()
      .then((list) => setTemplatePickerOptions(list))
      .catch(() => setTemplatePickerOptions([]))
      .finally(() => setTemplatePickerLoading(false));
  }, [saving]);

  const handleSelectSaveTemplate = useCallback(
    async (templateId: string) => {
      if (saving) {
        return;
      }
      try {
        const applied = await applyStampFieldTemplate(templateId);
        setSelectedTemplateId(applied.id);
        setSelectedTemplateName(applied.name);
        setTitleFieldLabel(applied.labels.titleFieldLabel);
        setPlaceFieldLabel(applied.labels.placeFieldLabel);
        setMemoFieldLabel(applied.labels.memoFieldLabel);
        setExtra1FieldLabel(applied.labels.extra1FieldLabel);
        setExtra2FieldLabel(applied.labels.extra2FieldLabel);
        setExtra3FieldLabel(applied.labels.extra3FieldLabel);
        setFieldPlaceholders({ ...applied.placeholders });
        setTemplatePickerVisible(false);
      } catch (err) {
        const msg = err instanceof Error ? err.message : '저장 유형을 적용하지 못했습니다.';
        showAlert('저장 유형', msg);
      }
    },
    [saving],
  );

  const handleSceneKeywordFill = useCallback(async () => {
    const uri = workingImageUri || imageUri;
    if (!uri || sceneAnalyzing || saving) {
      return;
    }
    if (!isSceneLabelSupported()) {
      Alert.alert('장면 키워드', '이 기기에서는 장면 분석을 지원하지 않습니다.');
      return;
    }
    setSceneAnalyzing(true);
    try {
      const draft = await suggestSceneMemo(uri);
      if (!draft) {
        Alert.alert('장면 키워드', '장면 키워드를 찾지 못했습니다.');
        return;
      }
      memoTouchedRef.current = true;
      setMemo((prev) => {
        const trimmed = prev.trim();
        if (!trimmed) {
          return draft;
        }
        if (trimmed.includes(draft)) {
          return prev;
        }
        return `${trimmed}\n${draft}`;
      });
      Alert.alert('장면 키워드', '메모에 초안을 넣었습니다. 필요하면 수정하세요.');
    } catch {
      Alert.alert('장면 키워드', '분석 중 오류가 발생했습니다.');
    } finally {
      setSceneAnalyzing(false);
    }
  }, [workingImageUri, imageUri, sceneAnalyzing, saving]);

  useEffect(() => {
    if (!visible) {
      return;
    }
    const sourceUri = workingImageUri ?? imageUri;
    if (!sourceUri) {
      setPreviewThumbUri(null);
      return;
    }

    let cancelled = false;
    const interactionTask = InteractionManager.runAfterInteractions(() => {
      if (cancelled) {
        return;
      }
      prepareStampPreviewThumb(sourceUri)
        .then((uri) => {
          if (!cancelled) {
            setPreviewThumbUri(uri);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setPreviewThumbUri(normalizeDisplayUri(sourceUri));
          }
        });
    });

    return () => {
      cancelled = true;
      interactionTask.cancel();
    };
  }, [visible, workingImageUri, imageUri]);

  useEffect(() => {
    if (!visible || isEdit || !prefetchedLocationSnapshot) {
      return;
    }
    if (!placeTouchedRef.current) {
      setPlaceLabel(prefetchedLocationSnapshot.placeLabel);
    }
    const coords = {
      latitude: prefetchedLocationSnapshot.latitude,
      longitude: prefetchedLocationSnapshot.longitude,
    };
    captureCoordsRef.current = coords;
    setCaptureCoords(coords);
  }, [visible, isEdit, prefetchedLocationSnapshot]);

  useEffect(() => {
    if (!visible || isEdit || !imageUri) {
      return;
    }

    let cancelled = false;
    const capturedAt = Date.now();

    if (!titleTouchedRef.current && !isFollowUpCreate) {
      void (async () => {
        try {
          const { getProjectJoin } = await import('../services/projectCollectSettings');
          const join = await getProjectJoin();
          if (cancelled || titleTouchedRef.current) return;
          setTitle(
            join?.name
              ? buildJoinAwareDefaultTitle(join.name, capturedAt, formatDefaultStampTitle)
              : formatDefaultStampTitle(capturedAt),
          );
        } catch {
          if (!cancelled && !titleTouchedRef.current) {
            setTitle(formatDefaultStampTitle(capturedAt));
          }
        }
      })();
    }

    if (!siteNameTouchedRef.current) {
      setSiteName(formatStampGroupName(capturedAt));
    }

    const applySnapshot = (snapshot: LocationSnapshot | null) => {
      if (!snapshot) {
        return;
      }
      // 빈 장소명으로 이미 채워진 값을 지우지 않음(재조회 실패 시 보호)
      if (!placeTouchedRef.current && snapshot.placeLabel?.trim()) {
        setPlaceLabel(snapshot.placeLabel);
      }
      const coords = {
        latitude: snapshot.latitude,
        longitude: snapshot.longitude,
      };
      captureCoordsRef.current = coords;
      setCaptureCoords(coords);
    };

    const loadSiteSettings = async () => {
      const [savedSiteName, pickerMode, lastFloor] = await Promise.all([
        getCurrentSiteName(),
        getFloorPickerMode(),
        getLastFloor(),
      ]);
      if (cancelled) {
        return;
      }
      setFloorPickerModeState(pickerMode);
      lastFloorRef.current = lastFloor;
      // always만 즉시 적용. school_only는 장소 확정 후 useEffect에서 적용(비학교 lastFloor 오염 방지)
      if (!floorTouchedRef.current && lastFloor && pickerMode === 'always') {
        setFloor(lastFloor);
      }
      if (!siteNameTouchedRef.current) {
        setSiteName(savedSiteName ? refreshStampGroupDate(savedSiteName, capturedAt) : formatStampGroupName(capturedAt));
      }
    };

    const applyQuickLocationCache = async () => {
      const fast = await getFastLocationSnapshot();
      if (cancelled || !fast) {
        return;
      }
      if (!placeTouchedRef.current && fast.placeLabel) {
        setPlaceLabel(fast.placeLabel);
      }
      if (!captureCoordsRef.current) {
        const coords = {
          latitude: fast.latitude,
          longitude: fast.longitude,
        };
        captureCoordsRef.current = coords;
        setCaptureCoords(coords);
      }
    };

    const fetchLocationFallback = async () => {
      setLocationLoading(true);
      try {
        await applyQuickLocationCache();

        const snapshot = await getCurrentLocationSnapshot();
        if (cancelled) {
          return;
        }
        applySnapshot(snapshot);
        if (!titleTouchedRef.current && !snapshot) {
          setTitle(formatDefaultStampTitle(capturedAt));
        }
      } catch {
        // 날짜·시간 제목은 이미 설정됨; 저장 폴더는 current_site_name 유지
      } finally {
        if (!cancelled) {
          setLocationLoading(false);
        }
      }
    };

    void loadSiteSettings();

    void (async () => {
      const gpsEnabled = await isGpsPlaceEnabled();
      if (cancelled) {
        return;
      }
      // 층 칩·로딩: GPS 장소 조회(사용/사용 안 함 모두). 카카오는 locationService에서만 분기.
      setLocationLookupEnabled(gpsEnabled);
      if (!gpsEnabled) {
        setLocationLoading(false);
        return;
      }

      if (prefetchedLocationSnapshot) {
        applySnapshot(prefetchedLocationSnapshot);
        // 장소명이 이미 있으면 중복 조회 생략. 좌표만 있거나 장소명이 비면 한 번 더 조회.
        if (prefetchedLocationSnapshot.placeLabel?.trim()) {
          setLocationLoading(false);
          return;
        }
        setLocationLoading(true);
        void (async () => {
          try {
            const refined = await getLocationSnapshotFromCoords(
              prefetchedLocationSnapshot.latitude,
              prefetchedLocationSnapshot.longitude,
            );
            if (cancelled) {
              return;
            }
            if (refined) {
              applySnapshot(refined);
            } else if (allowLiveLocationFallback) {
              await applyQuickLocationCache();
            }
          } catch {
            // 프리페치 좌표는 유지
          } finally {
            if (!cancelled) {
              setLocationLoading(false);
            }
          }
        })();
        return;
      }

      if (!allowLiveLocationFallback) {
        setLocationLoading(false);
        return;
      }

      if (locationPrefetchLoading) {
        setLocationLoading(true);
        void applyQuickLocationCache();
        return;
      }

      if (locationPrefetchFinished) {
        // 프리페치가 장소명 없이 끝난 경우 전체 조회로 보완
        void fetchLocationFallback();
        return;
      }

      void fetchLocationFallback();
    })();

    return () => {
      cancelled = true;
    };
  }, [
    visible,
    imageUri,
    isEdit,
    isFollowUpCreate,
    prefetchedLocationSnapshot,
    locationPrefetchLoading,
    locationPrefetchFinished,
    allowLiveLocationFallback,
  ]);

  useEffect(() => {
    if (!visible || !isEdit) {
      return;
    }
    let cancelled = false;
    (async () => {
      const pickerMode = await getFloorPickerMode();
      if (!cancelled) {
        setFloorPickerModeState(pickerMode);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [visible, isEdit]);

  // school_only: 장소·폴더가 학교일 때만 lastFloor 적용, 아니면 층 제거
  useEffect(() => {
    if (!visible || isEdit || floorTouchedRef.current) {
      return;
    }
    if (floorPickerMode === 'off') {
      setFloor(null);
      return;
    }
    if (floorPickerMode === 'always') {
      if (lastFloorRef.current) {
        setFloor(lastFloorRef.current);
      }
      return;
    }
    const allowed = isFloorAllowedForLabels(
      'school_only',
      placeLabel,
      siteName,
      groupName,
    );
    if (allowed) {
      if (lastFloorRef.current) {
        setFloor(lastFloorRef.current);
      }
    } else {
      setFloor(null);
    }
  }, [visible, isEdit, floorPickerMode, placeLabel, siteName, groupName]);

  const handleMicPress = async (target: SpeechTarget) => {
    // One recognizer only: while voice capture listens, a mic button picks the field.
    if (voice) {
      setVoiceTarget(target === 'sourceUrl' ? null : target);
      return;
    }
    if (listening && speechTarget === target) {
      stop();
      setSpeechTarget(null);
      return;
    }

    if (listening) {
      stop();
    }

    if (target === 'title') {
      titleTouchedRef.current = true;
      const { text: prepared, selection } = prepareSpeechTarget(title, titleSelectionRef.current);
      setTitle(prepared);
      applyTextSelection(selection, titleSelectionRef, setTitleSelection);
      speechInsertRef.current.title = speechSliceAtSelection(
        prepared,
        selection.start,
        selection.end,
      );
    } else if (target === 'memo') {
      memoTouchedRef.current = true;
      const { text: prepared, selection } = prepareSpeechTarget(memo, memoSelectionRef.current);
      setMemo(prepared);
      applyTextSelection(selection, memoSelectionRef, setMemoSelection);
      speechInsertRef.current.memo = speechSliceAtSelection(
        prepared,
        selection.start,
        selection.end,
      );
    } else if (target === 'place') {
      placeTouchedRef.current = true;
      const placeText = placeLabel ?? '';
      const { text: prepared, selection } = prepareSpeechTarget(placeText, placeSelectionRef.current);
      setPlaceLabel(prepared.trim() ? prepared : null);
      applyTextSelection(selection, placeSelectionRef, setPlaceSelection);
      speechInsertRef.current.place = speechSliceAtSelection(
        prepared,
        selection.start,
        selection.end,
      );
    } else if (target === 'extra1') {
      const { text: prepared, selection } = prepareSpeechTarget(extra1, extra1SelectionRef.current);
      setExtra1(prepared);
      applyTextSelection(selection, extra1SelectionRef, setExtra1Selection);
      speechInsertRef.current.extra1 = speechSliceAtSelection(
        prepared,
        selection.start,
        selection.end,
      );
    } else if (target === 'extra2') {
      const { text: prepared, selection } = prepareSpeechTarget(extra2, extra2SelectionRef.current);
      setExtra2(prepared);
      applyTextSelection(selection, extra2SelectionRef, setExtra2Selection);
      speechInsertRef.current.extra2 = speechSliceAtSelection(
        prepared,
        selection.start,
        selection.end,
      );
    } else if (target === 'extra3') {
      const { text: prepared, selection } = prepareSpeechTarget(extra3, extra3SelectionRef.current);
      setExtra3(prepared);
      applyTextSelection(selection, extra3SelectionRef, setExtra3Selection);
      speechInsertRef.current.extra3 = speechSliceAtSelection(
        prepared,
        selection.start,
        selection.end,
      );
    } else if (target === 'sourceUrl') {
      const { text: prepared, selection } = prepareSpeechTarget(
        sourceUrl,
        sourceUrlSelectionRef.current,
      );
      setSourceUrl(prepared);
      applyTextSelection(selection, sourceUrlSelectionRef, setSourceUrlSelection);
      speechInsertRef.current.sourceUrl = speechSliceAtSelection(
        prepared,
        selection.start,
        selection.end,
      );
    }

    setSpeechTarget(target);
    const started = await start();
    if (!started) {
      setSpeechTarget(null);
    }
  };

  const confirmTrashDelete = async () => {
    if (!stamp) {
      return;
    }

    setDeleting(true);
    try {
      const moved = await moveStampsToTrash([stamp.id]);
      if (moved === 0) {
        Alert.alert('삭제 실패', '스탬프를 찾을 수 없습니다.');
        return;
      }
      setImageViewerVisible(false);
      if (onTrashed) {
        onTrashed(stamp.id);
      } else {
        onSaved();
      }
      onClose();
    } catch (err) {
      Alert.alert(
        '삭제 실패',
        err instanceof Error ? err.message : '알 수 없는 오류가 발생했습니다.',
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleImageDeletePress = () => {
    void (async () => {
      if (saving || deleting) {
        return;
      }

      if (isEdit && stamp) {
        const confirmed = await confirmAlert(
          '휴지통으로 이동',
          '이 스탬프를 휴지통으로 옮깁니다.',
          { confirmText: '삭제', destructive: true },
        );
        if (confirmed) {
          void confirmTrashDelete();
        }
        return;
      }

      const confirmed = await confirmAlert('사진 버리기', '저장하지 않은 사진을 버립니다.', {
        confirmText: '버리기',
        destructive: true,
      });
      if (confirmed) {
        setImageViewerVisible(false);
        onClose();
      }
    })();
  };

  const openFolderPicker = async () => {
    setFolderPickerVisible(true);
    setFolderOptionsLoading(true);
    try {
      const folders = await listKnownStampGroupFolders();
      setFolderOptions(folders);
    } catch {
      setFolderOptions([]);
    } finally {
      setFolderOptionsLoading(false);
    }
  };

  const handleCloseViewer = () => {
    setPhotoMagnifyLock(false);
    setImageViewerVisible(false);
  };

  const leavePromptOpenRef = useRef(false);

  /* SAVE_SHEET_LEAVE: 저장·이미지 저장이 끝나기 전에 시트를 닫으면 확인한다. 되돌리: restore-save-sheet-leave.bat */
  const confirmStampSheetLeave = useCallback(async (): Promise<boolean> => {
    if (saving || leavePromptOpenRef.current) {
      return false;
    }
    leavePromptOpenRef.current = true;
    try {
      const confirmed = await confirmAlert('나가기', '저장하지 않고 나가시겠습니까?', {
        confirmText: '나가기',
        cancelText: '취소',
        destructive: true,
      });
      if (confirmed) {
        onClose();
      }
      return confirmed;
    } finally {
      leavePromptOpenRef.current = false;
    }
  }, [onClose, saving]);

  const handleSaveSheetBack = useCallback(() => {
    if (saveSheetBackLockRef.current || saving || leavePromptOpenRef.current) {
      return;
    }
    saveSheetBackLockRef.current = true;
    requestAnimationFrame(() => {
      saveSheetBackLockRef.current = false;
    });
    if (imageViewerVisible) {
      setPhotoMagnifyLock(false);
      setImageViewerVisible(false);
      return;
    }
    if (folderPickerVisible) {
      setFolderPickerVisible(false);
      return;
    }
    if (templatePickerVisible) {
      setTemplatePickerVisible(false);
      return;
    }
    if (joinPickerVisible) {
      if (!joinSwitchBusy) {
        setJoinPickerVisible(false);
      }
      return;
    }
    if (privacyModalOpen) {
      setPrivacyModalOpen(false);
      return;
    }
    if (slotSpeechOpen) {
      setSlotSpeechOpen(false);
      return;
    }
    void confirmStampSheetLeave();
  }, [
    saving,
    imageViewerVisible,
    folderPickerVisible,
    templatePickerVisible,
    joinPickerVisible,
    joinSwitchBusy,
    privacyModalOpen,
    slotSpeechOpen,
    confirmStampSheetLeave,
  ]);

  useEffect(() => {
    if (!visible || Platform.OS === 'web') {
      return;
    }
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      handleSaveSheetBack();
      return true;
    });
    return () => sub.remove();
  }, [visible, handleSaveSheetBack]);

  useEffect(() => {
    if (!visible) {
      return;
    }
    bindSaveSheetLeaveAsk(() => confirmStampSheetLeave());
    return () => bindSaveSheetLeaveAsk(null);
  }, [visible, confirmStampSheetLeave]);

  const persistFieldLabel = useCallback(
    async (
      field: 'title' | 'place' | 'memo' | 'extra1' | 'extra2' | 'extra3',
      nextLabel: string,
    ) => {
      try {
        if (field === 'title') {
          const safe = await writeTitleFieldLabel(nextLabel);
          setTitleFieldLabel(safe);
        } else if (field === 'place') {
          const safe = await writePlaceFieldLabel(nextLabel);
          setPlaceFieldLabel(safe);
        } else if (field === 'memo') {
          const safe = await writeMemoFieldLabel(nextLabel);
          setMemoFieldLabel(safe);
        } else if (field === 'extra1') {
          const safe = await writeExtra1FieldLabel(nextLabel);
          setExtra1FieldLabel(safe);
        } else if (field === 'extra2') {
          const safe = await writeExtra2FieldLabel(nextLabel);
          setExtra2FieldLabel(safe);
        } else {
          const safe = await writeExtra3FieldLabel(nextLabel);
          setExtra3FieldLabel(safe);
        }
        invalidateStampSaveModalLayoutCache();
      } catch (err) {
        setError(err instanceof Error ? err.message : '표시명 저장에 실패했습니다.');
      }
    },
    [],
  );

  const handleOpenViewer = () => {
    const source = workingImageUri ?? imageUri;
    if (!source || saving) {
      return;
    }
    // View-only zoom: do not re-encode / crop (Apply disabled).
    setImageViewerVisible(true);
  };

  const handleOcrFill = useCallback(async () => {
    const uri = workingImageUri || imageUri;
    if (!uri || ocrBusy || saving) {
      return;
    }
    setOcrBusy(true);
    try {
      const draft = await recognizeTitleMemoFromImage(uri);
      if (!draft) {
        Alert.alert('글자 읽기', '글자를 찾지 못했거나 읽을 수 없습니다.');
        return;
      }
      if (draft.title) {
        titleTouchedRef.current = true;
        setTitle(draft.title);
        applyTextSelection(
          { start: draft.title.length, end: draft.title.length },
          titleSelectionRef,
          setTitleSelection,
        );
      }
      if (draft.memo) {
        memoTouchedRef.current = true;
        setMemo(draft.memo);
        applyTextSelection(
          { start: draft.memo.length, end: draft.memo.length },
          memoSelectionRef,
          setMemoSelection,
        );
      }
      // Long OCR memo: scroll sheet so memo field is visible; field itself scrolls inside maxHeight.
      requestAnimationFrame(() => {
        scrollRef.current?.scrollToEnd({ animated: true });
      });
      Alert.alert('글자 읽기', '제목·메모 초안을 넣었습니다. 필요하면 수정하세요.');
    } catch {
      Alert.alert('글자 읽기', '읽는 중 오류가 발생했습니다.');
    } finally {
      setOcrBusy(false);
    }
  }, [workingImageUri, imageUri, ocrBusy, saving]);

  const handleQrUrlExtract = useCallback(async () => {
    const uri = workingImageUri || imageUri;
    if (!uri || qrBusy || saving) {
      return;
    }
    if (!isQrUrlExtractSupported()) {
      Alert.alert('URL 찾아 QR', '이 기기에서는 자동 찾기를 지원하지 않습니다. URL을 직접 입력하세요.');
      return;
    }
    setQrBusy(true);
    try {
      const urls = await extractHttpUrlsFromImage(uri);
      if (urls.length === 0) {
        Alert.alert('URL 찾아 QR', '사진에서 http(s) 주소를 찾지 못했습니다. 직접 입력하세요.');
        return;
      }
      if (urls.length === 1) {
        setSourceUrl(urls[0]);
        Alert.alert('URL 찾아 QR', '주소를 넣었습니다. 확인 후 저장하세요. (저장 JPEG에 QR)');
        return;
      }
      Alert.alert(
        'URL 선택',
        '여러 주소가 있습니다. 첫 번째를 넣었습니다. 필요하면 수정하세요.',
        [{ text: '확인', onPress: () => setSourceUrl(urls[0]) }],
      );
    } catch {
      Alert.alert('URL 찾아 QR', '찾는 중 오류가 발생했습니다.');
    } finally {
      setQrBusy(false);
    }
  }, [workingImageUri, imageUri, qrBusy, saving]);

  const handleQrUrlConnectCheck = useCallback(async () => {
    if (urlCheckBusy || saving) {
      return;
    }
    if (isBareSourceUrlPrefix(sourceUrl)) {
      Alert.alert('연결확인', '확인할 URL을 입력하세요.');
      return;
    }
    setUrlCheckBusy(true);
    try {
      const result = await checkQrUrlConnection(sourceUrl);
      Alert.alert('연결확인', result.message);
    } finally {
      setUrlCheckBusy(false);
    }
  }, [sourceUrl, urlCheckBusy, saving]);

  const handleOpenSourceUrl = useCallback(async () => {
    if (saving) {
      return;
    }
    const href = normalizeHttpUrl(sourceUrl);
    if (!href) {
      Alert.alert('열기', '열 수 있는 http(s) 주소가 아닙니다.');
      return;
    }
    try {
      await Linking.openURL(href);
    } catch {
      Alert.alert('열기', '이 주소를 열 수 없습니다.');
    }
  }, [saving, sourceUrl]);

  const commitExtraSlotCount = (next: number) => {
    const clamped = next <= 0 ? 0 : next >= 3 ? 3 : next;
    extraSlotGenRef.current += 1;
    preferredExtraSlotsRef.current = clamped;
    setExtraSlotCount(clamped);
    void setSaveExtraSlotCount(clamped);
  };

  const openNextExtraSlot = () => {
    if (saving || extraSlotCount >= 3) {
      return;
    }
    commitExtraSlotCount(extraSlotCount + 1);
  };

  const closeLastExtraSlot = () => {
    if (saving || extraSlotCount <= 0) {
      return;
    }
    const lastValue = extraSlotCount === 1 ? extra1 : extraSlotCount === 2 ? extra2 : extra3;
    if (lastValue.trim()) {
      return;
    }
    const closing = extraSlotCount === 1 ? 'extra1' : extraSlotCount === 2 ? 'extra2' : 'extra3';
    if (speechTarget === closing) {
      stop();
      setSpeechTarget(null);
    }
    if (extraSlotCount === 1) {
      setExtra1('');
    } else if (extraSlotCount === 2) {
      setExtra2('');
    } else {
      setExtra3('');
    }
    commitExtraSlotCount(extraSlotCount - 1);
  };

  const keptExtra1 = extraSlotCount >= 1 ? extra1 : '';
  const keptExtra2 = extraSlotCount >= 2 ? extra2 : '';
  const keptExtra3 = extraSlotCount >= 3 ? extra3 : '';
  const lastExtraEmpty =
    extraSlotCount === 1
      ? !extra1.trim()
      : extraSlotCount === 2
        ? !extra2.trim()
        : extraSlotCount === 3
          ? !extra3.trim()
          : false;

  const persistCurrentStamp = async (options: {
    skipIdleCaptionGallery: boolean;
  }): Promise<Stamp | null> => {
    const photoUri = workingImageUri ?? imageUri;
    if (!photoUri) {
      const msg = '저장할 사진이 없습니다. 다시 촬영하거나 앨범에서 선택해 주세요.';
      setError(msg);
      showAlert('저장', msg);
      return null;
    }

    const trimmedSource = sourceUrl.trim();
    const bareSource = isBareSourceUrlPrefix(trimmedSource);
    let resolvedSourceUrl: string | null;
    if (!qrCaptionEnabled) {
      resolvedSourceUrl = isEdit && stamp ? stamp.sourceUrl ?? null : null;
    } else {
      resolvedSourceUrl = bareSource ? null : normalizeHttpUrl(trimmedSource);
    }
    if (qrCaptionEnabled && !bareSource && !resolvedSourceUrl) {
      const msg = 'QR URL은 http:// 또는 https:// 만 사용할 수 있습니다.';
      setError(msg);
      showAlert('저장', msg);
      return null;
    }
    const folderLabel = isEdit ? groupName : siteName;
    const effectiveFloor = resolveStampFloor(
      floorPickerMode,
      floor,
      placeLabel,
      folderLabel,
    );
    if (isEdit && stamp) {
      const croppedImageUri = photoUri !== imageUri ? photoUri : undefined;
      return updateStamp({
        id: stamp.id,
        title,
        memo,
        extra1: keptExtra1,
        extra2: keptExtra2,
        extra3: keptExtra3,
        sourceUrl: resolvedSourceUrl,
        groupName,
        floor: effectiveFloor,
        placeLabel,
        croppedImageUri,
        captureForExport: captureStampForExport,
        templateId: selectedTemplateId,
        skipIdleCaptionGallery: options.skipIdleCaptionGallery,
        fieldLabels: {
          titleFieldLabel,
          placeFieldLabel,
          memoFieldLabel,
          extra1FieldLabel,
          extra2FieldLabel,
          extra3FieldLabel,
        },
        photoNotePad: serializePhotoNotePad(photoNoteItems),
      });
    }

    await setCurrentSiteName(siteName);
    if (effectiveFloor) {
      await setLastFloor(effectiveFloor);
    }
    const originalTempUri =
      originalCameraUriRef.current && photoUri !== originalCameraUriRef.current
        ? originalCameraUriRef.current
        : undefined;
    const created = await saveStamp({
      tempImageUri: photoUri,
      originalTempUri,
      title,
      memo,
      extra1: keptExtra1,
      extra2: keptExtra2,
      extra3: keptExtra3,
      sourceUrl: resolvedSourceUrl,
      groupName: siteName,
      latitude: captureCoordsRef.current?.latitude ?? null,
      longitude: captureCoordsRef.current?.longitude ?? null,
      floor: effectiveFloor,
      placeLabel,
      captureForExport: captureStampForExport,
      templateId: selectedTemplateId,
      parentId: followUpParent ? followUpParent.id : null,
      joinSendWay,
      skipIdleCaptionGallery: options.skipIdleCaptionGallery,
      fieldLabels: {
        titleFieldLabel,
        placeFieldLabel,
        memoFieldLabel,
        extra1FieldLabel,
        extra2FieldLabel,
        extra3FieldLabel,
      },
      photoNotePad: serializePhotoNotePad(photoNoteItems),
      takenAt: shotAt,
    });
    if (placeLabel?.trim()) {
      await setLastPlaceLabel(placeLabel);
    }
    const coords = captureCoordsRef.current;
    if (coords && placeLabel) {
      await setLastCapturePlaceCache({
        latitude: coords.latitude,
        longitude: coords.longitude,
        placeLabel,
      });
    }
    return created;
  };

  const handleSave = async () => {
    if (!imageUri && !workingImageUri) {
      const msg = '저장할 사진이 없습니다. 다시 촬영하거나 앨범에서 선택해 주세요.';
      setError(msg);
      showAlert('저장', msg);
      return;
    }
    if (saving) {
      return;
    }

    setSaving(true);
    setSaveIntent('app');
    setError(null);

    try {
      const persisted = await persistCurrentStamp({ skipIdleCaptionGallery: false });
      if (!persisted) {
        return;
      }
      onStampPersisted?.(persisted.id);
      onSaved();
      onClose();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : isEdit
            ? '수정에 실패했습니다.'
            : '저장에 실패했습니다.';
      setError(msg);
      showAlert(isEdit ? '수정' : '저장', msg);
    } finally {
      setSaving(false);
    }
  };

  const handlePreviewJpegGallerySave = async () => {
    if (!imageUri && !workingImageUri) {
      const msg = '저장할 사진이 없습니다. 다시 촬영하거나 앨범에서 선택해 주세요.';
      setError(msg);
      showAlert('저장', msg);
      return;
    }
    if (saving) {
      return;
    }

    setSaving(true);
    setSaveIntent('image');
    setError(null);

    try {
      const persisted = await persistCurrentStamp({ skipIdleCaptionGallery: true });
      if (!persisted) {
        return;
      }
      const { saved } = await saveStampsAsJpegToGallery(
        [persisted],
        {
          titleAlign: titleTextAlign,
          memoAlign: memoTextAlign,
          showDatetime,
          showFooterDatetime,
          textLayout: stampTextLayout,
          stampTextSize,
          watermarkStyle,
          coordsLabel,
          orgName: overlayOrgName,
          footerPhrase: overlayFooterPhrase,
          showOrgName: overlayShowOrgName,
          showFooterPhrase: overlayShowFooterPhrase,
          titleFieldLabel,
          placeFieldLabel,
          memoFieldLabel,
          extra1FieldLabel,
          extra2FieldLabel,
          extra3FieldLabel,
        },
        persisted.title,
        captureStampForExport,
      );
      if (saved === 0) {
        showAlert(
          '이미지 저장',
          Platform.OS === 'web'
            ? '앱 목록에는 저장했습니다. 다운로드는 실패했습니다.'
            : '앱 목록에는 저장했습니다. 갤러리는 실패했습니다.',
        );
      } else {
        showAlert(
          '이미지 저장 완료',
          Platform.OS === 'web'
            ? '이미지를 다운로드했습니다.'
            : '갤러리에 저장했습니다.',
        );
      }
      onSaved();
      onClose();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : isEdit
            ? '수정에 실패했습니다.'
            : '저장에 실패했습니다.';
      setError(msg);
      showAlert(isEdit ? '수정' : '저장', msg);
    } finally {
      setSaving(false);
    }
  };

  const photoUri = workingImageUri ?? imageUri;
  const handleFloorChipPress = useCallback(
    (value: StampFloor | null) => {
      floorTouchedRef.current = true;
      setFloor(value);
      if (floorDisplayMode !== 'cursor' || !value) {
        return;
      }
      const placeText = placeLabel ?? '';
      const { prefix, suffix } = speechSliceAtSelection(
        placeText,
        placeSelectionRef.current.start,
        placeSelectionRef.current.end,
      );
      placeTouchedRef.current = true;
      const merged = insertSpeechAtCursor(prefix, suffix, `${value}층`);
      setPlaceLabel(merged.trim() ? merged : null);
    },
    [floorDisplayMode, placeLabel],
  );

  const handleAddPhotoNote = () => {
    if (photoNoteItems.length >= PHOTO_NOTE_PAD_MAX) {
      showAlert('글 넣기', `사진 위 글은 ${PHOTO_NOTE_PAD_MAX}개까지입니다.`);
      return;
    }
    setPhotoNoteItems((prev) => [...prev, makePhotoNotePadItem(prev.length)]);
  };

  const showFloorPicker =
    (locationLookupEnabled &&
      floorPickerMode !== 'off' &&
      (floorPickerMode === 'always' ||
        isSchoolPlaceLabel(placeLabel) ||
        isSchoolPlaceLabel(siteName) ||
        isSchoolPlaceLabel(groupName) ||
        Boolean(isEdit && stamp?.floor))) ||
    Boolean(isEdit && stamp?.floor);

  const voiceFields: SheetField[] = (
    [
      ['title', titleFieldLabel, ['제목']],
      ['place', placeFieldLabel, ['장소', '위치']],
      ['memo', memoFieldLabel, ['메모', '설명', '내용']],
      ['extra1', extra1FieldLabel, []],
      ['extra2', extra2FieldLabel, []],
      ['extra3', extra3FieldLabel, []],
    ] as [SheetFieldKey, string, string[]][]
  ).map(([key, label, aliases]) => ({ key, names: [...new Set([label, ...aliases].filter(Boolean))] }));

  /** Memo gains a line; the other fields take the spoken value. */
  const setVoiceField = (key: SheetFieldKey, value: string) => {
    if (key === 'title') {
      titleTouchedRef.current = true;
      setTitle(value);
    } else if (key === 'place') {
      placeTouchedRef.current = true;
      setPlaceLabel(value || null);
    } else if (key === 'memo') {
      memoTouchedRef.current = true;
      setMemo((prev) => (value && prev.trim() ? `${prev.trim()}\n${value}` : value));
    } else {
      const slot = key === 'extra1' ? 1 : key === 'extra2' ? 2 : 3;
      if (slot > extraSlotCount) commitExtraSlotCount(slot);
      (key === 'extra1' ? setExtra1 : key === 'extra2' ? setExtra2 : setExtra3)(value);
    }
  };

  return (
    <>
    <Modal visible={visible} animationType="slide" transparent onRequestClose={handleSaveSheetBack}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheet}>
          <ScrollView
            ref={scrollRef}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[
              styles.scrollContent,
              Platform.OS === 'android' ? { paddingBottom: 8 + saveSheetKbInset } : null,
            ]}
            style={styles.scroll}
            bounces={false}
            onScroll={(event) => {
              saveSheetScrollYRef.current = event.nativeEvent.contentOffset.y;
            }}
            scrollEventThrottle={16}
          >
            <View style={styles.card}>
            <Text style={styles.heading}>
              {isEdit ? '스탬프 수정' : isFollowUpCreate ? '이음 스탬프 저장' : '스탬프 저장'}
            </Text>

            {voice && visible ? (
              <VoiceSaveSheetBar
                fields={voiceFields}
                target={voiceTarget}
                onTargetChange={setVoiceTarget}
                onFill={setVoiceField}
                onClear={(key) => setVoiceField(key, '')}
                onSave={() => void handleSave()}
                onDiscard={onClose}
              />
            ) : null}

            {isEdit && (onRequestFollowUp || onRequestCompare) ? (
              <View style={styles.followLinkRow}>
                {onRequestFollowUp ? (
                  <>
                    <Pressable
                      style={[styles.followLinkButton, saving ? { opacity: 0.5 } : null]}
                      onPress={() => {
                        void (async () => {
                          const confirmed = await confirmStampSheetLeave();
                          if (confirmed) {
                            onRequestFollowUp('camera');
                          }
                        })();
                      }}
                      disabled={saving}
                      accessibilityRole="button"
                      accessibilityLabel="이음 촬영"
                    >
                      <Text style={styles.followLinkButtonText}>이음 촬영</Text>
                    </Pressable>
                    <Pressable
                      style={[styles.followLinkButton, saving ? { opacity: 0.5 } : null]}
                      onPress={() => {
                        void (async () => {
                          const confirmed = await confirmStampSheetLeave();
                          if (confirmed) {
                            onRequestFollowUp('album');
                          }
                        })();
                      }}
                      disabled={saving}
                      accessibilityRole="button"
                      accessibilityLabel="앨범 이음"
                    >
                      <Text style={styles.followLinkButtonText}>앨범 이음</Text>
                    </Pressable>
                  </>
                ) : null}
                {onRequestCompare ? (
                  <Pressable
                    style={[styles.followLinkButton, saving ? { opacity: 0.5 } : null]}
                    onPress={onRequestCompare}
                    disabled={saving}
                    accessibilityRole="button"
                    accessibilityLabel="연결 비교"
                  >
                    <Text style={styles.followLinkButtonText}>연결 비교</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            {isFollowUpCreate ? (
              <Text style={styles.followLinkHint}>처음과 연결되는 새 스탬프로 저장합니다.</Text>
            ) : null}

            <View style={styles.templatePickRow}>
              <View style={styles.templatePickLabelRow}>
                <Text style={styles.siteLabel}>저장 유형</Text>
                {collectJoinName ? (
                  <Pressable
                    onPress={openJoinPicker}
                    disabled={saving || joinSwitchBusy}
                    accessibilityRole="button"
                    accessibilityLabel={`취합전송, ${collectJoinName}, 탭하면 참여 사업 변경`}
                    accessibilityHint="참여한 사업 목록에서 다른 사업으로 바꿉니다"
                    hitSlop={6}
                  >
                    <Text style={styles.collectTxBadge} numberOfLines={1}>
                      {`취합전송 · ${collectJoinName}`}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
              <Pressable
                style={[styles.templatePickButton, saving ? { opacity: 0.5 } : null]}
                onPress={openTemplatePicker}
                disabled={saving}
                accessibilityRole="button"
                accessibilityLabel={
                  collectJoinName
                    ? `저장 유형, ${selectedTemplateName}, 취합전송, ${collectJoinName}`
                    : `저장 유형, ${selectedTemplateName}`
                }
              >
                <Text style={styles.templatePickButtonText} numberOfLines={1}>
                  {selectedTemplateName}
                </Text>
                <Text style={styles.templatePickHint}>선택 · 다음 촬영 기본</Text>
              </Pressable>
            </View>

            {photoUri ? (
              <Pressable
                onPress={handleOpenViewer}
                disabled={saving}
                accessibilityLabel="사진과 표시 글 크게 보기"
                accessibilityHint="탭하면 사진과 제목·메모를 크게 봅니다."
              >
                <View style={styles.previewWrap}>
                  <StampSavePreview
                    imageUri={previewThumbUri ?? normalizeDisplayUri(photoUri)}
                    imageLoading={false}
                    title={title}
                    memo={memo}
                    extra1={keptExtra1}
                    extra2={keptExtra2}
                    extra3={keptExtra3}
                    placeLabel={placeLabel}
                    titleAlign={titleTextAlign}
                    memoAlign={memoTextAlign}
                    textLayout={stampTextLayout}
                    stampTextSize={stampTextSize}
                    watermarkStyle={watermarkStyle}
                    coordsLabel={coordsLabel}
                    showDatetime={showDatetime}
                    showFooterDatetime={showFooterDatetime}
                    createdAt={isEdit && stamp ? stamp.createdAt : Date.now()}
                    shotAt={isEdit && stamp ? stamp.takenAt ?? null : shotAt}
                    qrSourceUrl={sourceUrl}
                    orgName={overlayOrgName}
                    footerPhrase={overlayFooterPhrase}
                    showOrgName={overlayShowOrgName}
                    showFooterPhrase={overlayShowFooterPhrase}
                    titleFieldLabel={titleFieldLabel}
                    placeFieldLabel={placeFieldLabel}
                    memoFieldLabel={memoFieldLabel}
                    extra1FieldLabel={extra1FieldLabel}
                    extra2FieldLabel={extra2FieldLabel}
                    extra3FieldLabel={extra3FieldLabel}
                    floor={floor}
                    latitude={isEdit && stamp ? stamp.latitude : captureCoords?.latitude}
                    longitude={isEdit && stamp ? stamp.longitude : captureCoords?.longitude}
                    variant="thumbnail"
                    photoNoteItems={photoNoteItems}
                  />
                  <Image
                      source={zoomEditIcon}
                      style={[
                        styles.zoomEditBadge,
                        cameraHand === 'left' ? styles.zoomEditBadgeLeft : styles.zoomEditBadgeRight,
                      ]}
                      resizeMode="contain"
                      pointerEvents="none"
                      accessibilityElementsHidden
                      importantForAccessibility="no-hide-descendants"
                    />
                </View>
              </Pressable>
            ) : null}

            {photoUri &&
            (saveSheetImageButton ||
              (privacyBlurEnabled && isPrivacyBlurSupported()) ||
              (ocrTitleMemoEnabled && isOcrTitleMemoSupported()) ||
              qrCaptionEnabled ||
              (mlkitSceneLabelEnabled && isSceneLabelSupported())) ? (
              <View style={styles.photoActionRow}>
                {saveSheetImageButton ? (
                <Pressable
                  style={[styles.privacyBlurBtn, saving ? { opacity: 0.5 } : null]}
                  onPress={() => void handlePreviewJpegGallerySave()}
                  disabled={saving}
                  accessibilityRole="button"
                  accessibilityLabel="이미지 저장"
                  accessibilityHint="제목과 메모가 입혀진 사진을 갤러리에 넣습니다"
                >
                  {saving && saveIntent === 'image' ? (
                    <ActivityIndicator color="#1d4ed8" />
                  ) : (
                    <Text style={styles.privacyBlurBtnText}>이미지 저장</Text>
                  )}
                </Pressable>
                ) : null}
                {privacyBlurEnabled && isPrivacyBlurSupported() ? (
                  <Pressable
                    style={[styles.privacyBlurBtn, saving ? { opacity: 0.5 } : null]}
                    onPress={() => setPrivacyModalOpen(true)}
                    disabled={saving}
                    accessibilityRole="button"
                    accessibilityLabel="개인정보 가리기"
                  >
                    <Text style={styles.privacyBlurBtnText}>개인정보 가리기</Text>
                  </Pressable>
                ) : null}
                {ocrTitleMemoEnabled && isOcrTitleMemoSupported() ? (
                  <Pressable
                    style={[styles.ocrFillBtn, saving || ocrBusy ? { opacity: 0.5 } : null]}
                    onPress={() => void handleOcrFill()}
                    disabled={saving || ocrBusy}
                    accessibilityRole="button"
                    accessibilityLabel="글자 읽어 채우기"
                  >
                    {ocrBusy ? (
                      <ActivityIndicator color="#0f766e" />
                    ) : (
                      <Text style={styles.ocrFillBtnText}>글자 읽어 채우기</Text>
                    )}
                  </Pressable>
                ) : null}
                {qrCaptionEnabled ? (
                  <Pressable
                    style={[styles.ocrFillBtn, saving || qrBusy ? { opacity: 0.5 } : null]}
                    onPress={() => void handleQrUrlExtract()}
                    disabled={saving || qrBusy}
                    accessibilityRole="button"
                    accessibilityLabel="URL 찾아 QR"
                  >
                    {qrBusy ? (
                      <ActivityIndicator color="#0f766e" />
                    ) : (
                      <Text style={styles.ocrFillBtnText}>URL 찾아 QR</Text>
                    )}
                  </Pressable>
                ) : null}
                {mlkitSceneLabelEnabled && isSceneLabelSupported() ? (
                  <Pressable
                    style={[styles.ocrFillBtn, saving || sceneAnalyzing ? { opacity: 0.5 } : null]}
                    onPress={() => void handleSceneKeywordFill()}
                    disabled={saving || sceneAnalyzing}
                    accessibilityRole="button"
                    accessibilityLabel="장면 키워드"
                  >
                    {sceneAnalyzing ? (
                      <ActivityIndicator color="#0f766e" />
                    ) : (
                      <Text style={styles.ocrFillBtnText}>장면 키워드</Text>
                    )}
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            {qrCaptionEnabled ? (
              <View>
                <SaveKbClearHost id="sourceUrl" hosts={saveFieldHostRefs}>
                <VoiceInputField
                  label="QR URL"
                  value={sourceUrl}
                  onChangeText={setSourceUrl}
                  onMicPress={() => handleMicPress('sourceUrl')}
                  listening={listening && speechTarget === 'sourceUrl'}
                  speechAvailable={available}
                  onFocus={() => openSaveFieldKbClear('sourceUrl')}
                  selection={sourceUrlSelection}
                  onSelectionChange={(selection) => {
                    sourceUrlSelectionRef.current = selection;
                    setSourceUrlSelection(selection);
                  }}
                  textAlign="left"
                  cameraHand={cameraHand}
                  fontSize={inputFontSizeForStampText(stampTextSize)}
                  placeholderHint="https://… (확인 후 저장)"
                />
                </SaveKbClearHost>
                <View style={styles.photoActionRow}>
                  <Pressable
                    style={[
                      styles.ocrFillBtn,
                      saving || urlCheckBusy ? { opacity: 0.5 } : null,
                    ]}
                    onPress={() => void handleQrUrlConnectCheck()}
                    disabled={saving || urlCheckBusy}
                    accessibilityRole="button"
                    accessibilityLabel="연결확인"
                  >
                    {urlCheckBusy ? (
                      <ActivityIndicator color="#0f766e" />
                    ) : (
                      <Text style={styles.ocrFillBtnText}>연결확인</Text>
                    )}
                  </Pressable>
                  <Pressable
                    style={[styles.ocrFillBtn, saving ? { opacity: 0.5 } : null]}
                    onPress={() => void handleOpenSourceUrl()}
                    disabled={saving}
                    accessibilityRole="button"
                    accessibilityLabel="주소 열기"
                  >
                    <Text style={styles.ocrFillBtnText}>열기</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}

            {!isEdit ? (
              <View style={styles.siteField}>
                <Text style={styles.siteLabel}>저장 폴더(앨범)</Text>
                <SaveKbClearHost id="folderSite" hosts={saveFieldHostRefs}>
                <View style={styles.folderInputRow}>
                  {cameraHand === 'left' ? (
                    <Pressable style={styles.folderPickButton} onPress={() => void openFolderPicker()}>
                      <Text style={styles.folderPickButtonText}>선택</Text>
                    </Pressable>
                  ) : null}
                  <TextInput
                    style={styles.folderInput}
                    value={siteName}
                    onChangeText={(text) => {
                      siteNameTouchedRef.current = true;
                      setSiteName(text);
                    }}
                    onFocus={() => openSaveFieldKbClear('folderSite')}
                    placeholder="예: 20260609_역삼동 (비우면 기본)"
                    maxLength={80}
                  />
                  {cameraHand === 'right' ? (
                    <Pressable style={styles.folderPickButton} onPress={() => void openFolderPicker()}>
                      <Text style={styles.folderPickButtonText}>선택</Text>
                    </Pressable>
                  ) : null}
                </View>
                </SaveKbClearHost>
                {locationLookupEnabled && locationLoading ? (
                  <Text style={styles.locationHint}>위치 확인 중…</Text>
                ) : null}
              </View>
            ) : (
              <View style={styles.siteField}>
                <Text style={styles.siteLabel}>저장 폴더(앨범)</Text>
                <SaveKbClearHost id="folderGroup" hosts={saveFieldHostRefs}>
                <View style={styles.folderInputRow}>
                  {cameraHand === 'left' ? (
                    <Pressable style={styles.folderPickButton} onPress={() => void openFolderPicker()}>
                      <Text style={styles.folderPickButtonText}>선택</Text>
                    </Pressable>
                  ) : null}
                  <TextInput
                    style={styles.folderInput}
                    value={groupName}
                    onChangeText={setGroupName}
                    onFocus={() => openSaveFieldKbClear('folderGroup')}
                    placeholder="예: 20260608_OO초 (비우면 기본)"
                    maxLength={80}
                  />
                  {cameraHand === 'right' ? (
                    <Pressable style={styles.folderPickButton} onPress={() => void openFolderPicker()}>
                      <Text style={styles.folderPickButtonText}>선택</Text>
                    </Pressable>
                  ) : null}
                </View>
                </SaveKbClearHost>
                <Text style={styles.locationHint}>
                  선택한 스탬프만 이동합니다. 앱 폴더와 갤러리 앨범이 함께 변경됩니다.
                </Text>
              </View>
            )}

            <SaveKbClearHost id="title" hosts={saveFieldHostRefs}>
              <VoiceInputField
                label={titleFieldLabel}
                labelEditable
                onLabelCommit={(next) => void persistFieldLabel('title', next)}
                value={title}
                onChangeText={(text) => {
                  titleTouchedRef.current = true;
                  setTitle(text);
                }}
                onMicPress={() => handleMicPress('title')}
                listening={listening && speechTarget === 'title'}
                speechAvailable={available}
                onFocus={() => openSaveFieldKbClear('title')}
                selection={titleSelection}
                onSelectionChange={(selection) => {
                  titleSelectionRef.current = selection;
                  setTitleSelection(selection);
                }}
                textAlign={titleTextAlign}
                cameraHand={cameraHand}
                fontSize={inputFontSizeForStampText(stampTextSize)}
                placeholderHint={fieldPlaceholders.title}
              />
            </SaveKbClearHost>

            <SaveKbClearHost id="place" hosts={saveFieldHostRefs}>
            <VoiceInputField
              label={placeFieldLabel}
              labelEditable
              onLabelCommit={(next) => void persistFieldLabel('place', next)}
              value={placeLabel ?? ''}
              onChangeText={(text) => {
                placeTouchedRef.current = true;
                setPlaceLabel(text.trim() ? text : null);
              }}
              onMicPress={() => handleMicPress('place')}
              listening={listening && speechTarget === 'place'}
              speechAvailable={available}
              onFocus={() => openSaveFieldKbClear('place')}
              selection={placeSelection}
              onSelectionChange={(selection) => {
                placeSelectionRef.current = selection;
                setPlaceSelection(selection);
              }}
              textAlign="left"
              cameraHand={cameraHand}
              fontSize={inputFontSizeForStampText(stampTextSize)}
              placeholderHint={fieldPlaceholders.place}
            />
            </SaveKbClearHost>

            {showFloorPicker ? (
              <View style={styles.siteField}>
                <Text style={styles.siteLabel}>층</Text>
                <View style={styles.floorRow}>
                  {FLOOR_OPTIONS.map((option) => {
                    const selected = floor === option.value;
                    return (
                      <Pressable
                        key={option.label}
                        style={[styles.floorChip, selected && styles.floorChipSelected]}
                        onPress={() => handleFloorChipPress(option.value)}
                      >
                        <Text
                          style={[styles.floorChipText, selected && styles.floorChipTextSelected]}
                        >
                          {option.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {extraSlotCount >= 1 ? (
            <SaveKbClearHost id="extra1" hosts={saveFieldHostRefs}>
            <VoiceInputField
              label={extra1FieldLabel}
              labelEditable
              onLabelCommit={(next) => void persistFieldLabel('extra1', next)}
              value={extra1}
              onChangeText={setExtra1}
              onMicPress={() => handleMicPress('extra1')}
              listening={listening && speechTarget === 'extra1'}
              speechAvailable={available}
              onFocus={() => openSaveFieldKbClear('extra1')}
              selection={extra1Selection}
              onSelectionChange={(selection) => {
                extra1SelectionRef.current = selection;
                setExtra1Selection(selection);
              }}
              textAlign={titleTextAlign}
              cameraHand={cameraHand}
              fontSize={inputFontSizeForStampText(stampTextSize)}
              placeholderHint={fieldPlaceholders.extra1}
            />
            </SaveKbClearHost>
            ) : null}

            {extraSlotCount >= 2 ? (
            <SaveKbClearHost id="extra2" hosts={saveFieldHostRefs}>
            <VoiceInputField
              label={extra2FieldLabel}
              labelEditable
              onLabelCommit={(next) => void persistFieldLabel('extra2', next)}
              value={extra2}
              onChangeText={setExtra2}
              onMicPress={() => handleMicPress('extra2')}
              listening={listening && speechTarget === 'extra2'}
              speechAvailable={available}
              onFocus={() => openSaveFieldKbClear('extra2')}
              selection={extra2Selection}
              onSelectionChange={(selection) => {
                extra2SelectionRef.current = selection;
                setExtra2Selection(selection);
              }}
              textAlign={titleTextAlign}
              cameraHand={cameraHand}
              fontSize={inputFontSizeForStampText(stampTextSize)}
              placeholderHint={fieldPlaceholders.extra2}
            />
            </SaveKbClearHost>
            ) : null}

            {extraSlotCount >= 3 ? (
            <SaveKbClearHost id="extra3" hosts={saveFieldHostRefs}>
            <VoiceInputField
              label={extra3FieldLabel}
              labelEditable
              onLabelCommit={(next) => void persistFieldLabel('extra3', next)}
              value={extra3}
              onChangeText={setExtra3}
              onMicPress={() => handleMicPress('extra3')}
              listening={listening && speechTarget === 'extra3'}
              speechAvailable={available}
              onFocus={() => openSaveFieldKbClear('extra3')}
              selection={extra3Selection}
              onSelectionChange={(selection) => {
                extra3SelectionRef.current = selection;
                setExtra3Selection(selection);
              }}
              textAlign={titleTextAlign}
              cameraHand={cameraHand}
              fontSize={inputFontSizeForStampText(stampTextSize)}
              placeholderHint={fieldPlaceholders.extra3}
            />
            </SaveKbClearHost>
            ) : null}

            {extraSlotCount < 3 || lastExtraEmpty ? (
              <View style={styles.photoActionRow}>
                {extraSlotCount < 3 ? (
                  <Pressable
                    style={styles.ocrFillBtn}
                    onPress={openNextExtraSlot}
                    disabled={saving}
                    accessibilityRole="button"
                    accessibilityLabel="입력 칸 추가"
                  >
                    <Text style={styles.ocrFillBtnText}>+ 칸 추가</Text>
                  </Pressable>
                ) : null}
                {lastExtraEmpty ? (
                  <Pressable
                    style={styles.ocrFillBtn}
                    onPress={closeLastExtraSlot}
                    disabled={saving}
                    accessibilityRole="button"
                    accessibilityLabel="마지막 빈 칸 접기"
                  >
                    <Text style={styles.ocrFillBtnText}>칸 줄이기</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            <SaveKbClearHost id="memo" hosts={saveFieldHostRefs}>
            <VoiceInputField
              label={memoFieldLabel}
              labelEditable
              onLabelCommit={(next) => void persistFieldLabel('memo', next)}
              value={memo}
              onChangeText={(text) => {
                memoTouchedRef.current = true;
                setMemo(text);
              }}
              onMicPress={() => handleMicPress('memo')}
              listening={listening && speechTarget === 'memo'}
              speechAvailable={available}
              multiline
              onFocus={() => openSaveFieldKbClear('memo')}
              selection={memoSelection}
              onSelectionChange={(selection) => {
                memoSelectionRef.current = selection;
                setMemoSelection(selection);
              }}
              textAlign={memoTextAlign}
              cameraHand={cameraHand}
              fontSize={inputFontSizeForStampText(stampTextSize)}
              placeholderHint={fieldPlaceholders.memo}
            />
            </SaveKbClearHost>
            {sceneAnalyzing ? (
              <Text style={styles.locationHint}>장면 분석 중…</Text>
            ) : null}

            {error ? <Text style={styles.error}>{error}</Text> : null}
          </View>
          </ScrollView>
          {collectJoinName && !isEdit ? (
            <Text style={styles.collectSaveHint} numberOfLines={2}>
              {`이 사진이 「${collectJoinName}」으로 전송됩니다`}
            </Text>
          ) : null}
          <View style={styles.actionsFooter} ref={saveSheetFooterRef} collapsable={false}>
            <View style={styles.actions}>
              <Pressable style={styles.cancelButton} onPress={onClose} disabled={saving}>
                <Text style={styles.cancelText}>취소</Text>
              </Pressable>
              <Pressable style={styles.saveButton} onPress={handleSave} disabled={saving}>
                {saving && saveIntent === 'app' ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.saveText}>{isEdit ? '수정' : '저장'}</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>

    <Modal
      visible={imageViewerVisible && (workingImageUri ?? imageUri) != null}
      transparent
      animationType="fade"
      onRequestClose={handleCloseViewer}
    >
      <GestureHandlerRootView style={styles.imageViewerRoot}>
        <View style={styles.imageViewerOverlay}>
          {workingImageUri ?? imageUri ? (
            <View style={styles.imageViewerContent}>
              <StampSaveZoomViewer scrollEnabled={!photoNoteDragLock && !photoMagnifyLock}>
                <StampSavePreview
                  imageUri={normalizeDisplayUri(workingImageUri ?? imageUri!)}
                  imageLoading={false}
                  title={title}
                  memo={memo}
                  extra1={keptExtra1}
                  extra2={keptExtra2}
                  extra3={keptExtra3}
                  placeLabel={placeLabel}
                  titleAlign={titleTextAlign}
                  memoAlign={memoTextAlign}
                  textLayout={stampTextLayout}
                  stampTextSize={stampTextSize}
                  watermarkStyle={watermarkStyle}
                  coordsLabel={coordsLabel}
                  showDatetime={showDatetime}
                  showFooterDatetime={showFooterDatetime}
                  createdAt={isEdit && stamp ? stamp.createdAt : Date.now()}
                  shotAt={isEdit && stamp ? stamp.takenAt ?? null : shotAt}
                  qrSourceUrl={sourceUrl}
                  orgName={overlayOrgName}
                  footerPhrase={overlayFooterPhrase}
                  showOrgName={overlayShowOrgName}
                  showFooterPhrase={overlayShowFooterPhrase}
                  titleFieldLabel={titleFieldLabel}
                  placeFieldLabel={placeFieldLabel}
                  memoFieldLabel={memoFieldLabel}
                  extra1FieldLabel={extra1FieldLabel}
                  extra2FieldLabel={extra2FieldLabel}
                  extra3FieldLabel={extra3FieldLabel}
                  floor={floor}
                  latitude={isEdit && stamp ? stamp.latitude : captureCoords?.latitude}
                  longitude={isEdit && stamp ? stamp.longitude : captureCoords?.longitude}
                  variant="fullscreen"
                  photoNoteItems={photoNoteItems}
                  photoNoteEditable
                  onPhotoNoteMove={(id, nx, ny) => {
                    setPhotoNoteItems((prev) => movePhotoNotePadItem(prev, id, nx, ny));
                  }}
                  onPhotoNoteBody={(id, body) => {
                    setPhotoNoteItems((prev) => setPhotoNotePadBody(prev, id, body));
                  }}
                  onPhotoNoteRemove={(id) => {
                    setPhotoNoteItems((prev) => dropPhotoNotePadItem(prev, id));
                  }}
                  onPhotoNoteDragLock={setPhotoNoteDragLock}
                  onPhotoMagnifyLock={setPhotoMagnifyLock}
                  onPhotoNoteStyleChange={(id, patch) => {
                    setPhotoNoteItems((prev) => setPhotoNotePadStyle(prev, id, patch));
                  }}
                />
              </StampSaveZoomViewer>
            </View>
          ) : null}
          {/* NOTE_PAD_TUNE_HOST: 글 넣기를 닫기와 같은 줄(손잡이 쪽)에 둔다. 되돌리: restore-note-pad-tune.bat */}
          <View
            style={[
              styles.imageViewerActionBar,
              cameraHand === 'left'
                ? styles.imageViewerActionBarLeft
                : styles.imageViewerActionBarRight,
            ]}
          >
            <Pressable
              style={styles.imageViewerCloseButton}
              onPress={handleAddPhotoNote}
              accessibilityRole="button"
              accessibilityLabel="글 넣기"
            >
              <Text style={styles.imageViewerCloseText}>글 넣기</Text>
            </Pressable>
            <Pressable
              style={styles.imageViewerCloseButton}
              onPress={handleCloseViewer}
              accessibilityLabel="저장 화면으로 돌아가기"
            >
              <Text style={styles.imageViewerCloseText}>닫기</Text>
            </Pressable>
          </View>
          <View style={styles.imageViewerDeleteBar}>
            <Pressable
              style={[styles.imageViewerDeleteButton, deleting && styles.imageViewerDeleteButtonDisabled]}
              onPress={handleImageDeletePress}
              disabled={deleting || saving}
            >
              {deleting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.imageViewerDeleteText}>
                  {isEdit ? '휴지통으로 이동' : '사진 버리기'}
                </Text>
              )}
            </Pressable>
          </View>
        </View>
      </GestureHandlerRootView>
    </Modal>

    <Modal
      visible={folderPickerVisible}
      transparent
      animationType="fade"
      onRequestClose={() => setFolderPickerVisible(false)}
    >
      <Pressable style={styles.folderPickerOverlay} onPress={() => setFolderPickerVisible(false)}>
        <Pressable style={styles.folderPickerCard} onPress={() => {}}>
          <Text style={styles.folderPickerTitle}>저장 폴더 선택</Text>
          {folderOptionsLoading ? (
            <ActivityIndicator style={styles.folderPickerLoading} color="#2563eb" />
          ) : (
            <FlatList
              data={['', ...folderOptions]}
              keyExtractor={(item) => item || '__default__'}
              style={styles.folderPickerList}
              keyboardShouldPersistTaps="handled"
              ListEmptyComponent={
                <Text style={styles.folderPickerEmpty}>저장된 폴더가 없습니다. 직접 입력해 주세요.</Text>
              }
              renderItem={({ item }) => (
                <Pressable
                  style={styles.folderPickerItem}
                  onPress={() => {
                    if (isEdit) {
                      setGroupName(item);
                    } else {
                      siteNameTouchedRef.current = true;
                      setSiteName(item);
                    }
                    setFolderPickerVisible(false);
                  }}
                >
                  <Text style={styles.folderPickerItemText}>{item || '(기본 폴더)'}</Text>
                </Pressable>
              )}
            />
          )}
          <Pressable style={styles.folderPickerClose} onPress={() => setFolderPickerVisible(false)}>
            <Text style={styles.folderPickerCloseText}>닫기</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>

    <Modal
      visible={templatePickerVisible}
      transparent
      animationType="fade"
      onRequestClose={() => setTemplatePickerVisible(false)}
    >
      <Pressable style={styles.folderPickerOverlay} onPress={() => setTemplatePickerVisible(false)}>
        <Pressable style={styles.folderPickerCard} onPress={() => {}}>
          <Text style={styles.folderPickerTitle}>저장 유형 선택</Text>
          <Text style={styles.templatePickerSubHint}>
            고른 유형이 이번 스탬프와 다음 촬영 기본값에 적용됩니다.
          </Text>
          {templatePickerLoading ? (
            <ActivityIndicator style={styles.folderPickerLoading} color="#2563eb" />
          ) : (
            <FlatList
              data={templatePickerOptions}
              keyExtractor={(item) => item.id}
              style={styles.folderPickerList}
              keyboardShouldPersistTaps="handled"
              ListEmptyComponent={
                <Text style={styles.folderPickerEmpty}>선택 가능한 유형이 없습니다.</Text>
              }
              renderItem={({ item }) => {
                const selected = item.id === selectedTemplateId;
                return (
                  <Pressable
                    style={styles.folderPickerItem}
                    onPress={() => void handleSelectSaveTemplate(item.id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={item.name}
                  >
                    <Text
                      style={[
                        styles.folderPickerItemText,
                        selected ? styles.templatePickerItemSelected : null,
                      ]}
                    >
                      {item.name}
                      {selected ? ' · 선택됨' : ''}
                    </Text>
                  </Pressable>
                );
              }}
            />
          )}
          <Pressable
            style={styles.folderPickerClose}
            onPress={() => setTemplatePickerVisible(false)}
          >
            <Text style={styles.folderPickerCloseText}>닫기</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>

    <Modal
      visible={joinPickerVisible}
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (!joinSwitchBusy) setJoinPickerVisible(false);
      }}
    >
      <Pressable
        style={styles.folderPickerOverlay}
        onPress={() => {
          if (!joinSwitchBusy) setJoinPickerVisible(false);
        }}
      >
        <Pressable style={styles.folderPickerCard} onPress={() => {}}>
          <Text style={styles.folderPickerTitle}>참여 사업 선택</Text>
          <Text style={styles.templatePickerSubHint}>
            고른 사업으로 연결을 바꿉니다. 이후 저장분이 그 사업으로 올라갑니다.
          </Text>
          {joinPickerLoading || joinSwitchBusy ? (
            <ActivityIndicator style={styles.folderPickerLoading} color="#2563eb" />
          ) : (
            <FlatList
              data={joinPickerOptions}
              keyExtractor={(item) => item.projectId}
              style={styles.folderPickerList}
              keyboardShouldPersistTaps="handled"
              ListEmptyComponent={
                <Text style={styles.folderPickerEmpty}>참여 이력이 없습니다.</Text>
              }
              renderItem={({ item }) => {
                const selected = item.projectId === collectJoinId;
                return (
                  <Pressable
                    style={styles.folderPickerItem}
                    onPress={() => handleSelectJoinProject(item)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={item.name}
                  >
                    <Text
                      style={[
                        styles.folderPickerItemText,
                        selected ? styles.templatePickerItemSelected : null,
                      ]}
                      numberOfLines={2}
                    >
                      {item.name}
                      {selected ? ' · 연결 중' : ''}
                    </Text>
                  </Pressable>
                );
              }}
            />
          )}
          <Pressable
            style={styles.folderPickerClose}
            onPress={() => {
              if (!joinSwitchBusy) setJoinPickerVisible(false);
            }}
          >
            <Text style={styles.folderPickerCloseText}>닫기</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>

    <PrivacyBlurModal
      visible={privacyModalOpen}
      imageUri={photoUri}
      onClose={() => setPrivacyModalOpen(false)}
      onApplied={(blurredUri) => {
        setWorkingImageUri(blurredUri);
        setPrivacyModalOpen(false);
      }}
    />

    <SaveSlotSpeechSheet
      visible={slotSpeechOpen}
      titleLabel={titleFieldLabel}
      placeLabel={placeFieldLabel}
      memoLabel={memoFieldLabel}
      titleHint={fieldPlaceholders.title}
      placeHint={fieldPlaceholders.place}
      memoHint={fieldPlaceholders.memo}
      templateName={selectedTemplateName}
      templateId={selectedTemplateId}
      templateOptions={templatePickerOptions}
      templateOptionsLoading={templatePickerLoading}
      onSelectTemplate={handleSelectSaveTemplate}
      onRequestTemplateList={() => {
        setTemplatePickerLoading(true);
        void listStampFieldTemplatesForFilter()
          .then((list) => setTemplatePickerOptions(list))
          .catch(() => setTemplatePickerOptions([]))
          .finally(() => setTemplatePickerLoading(false));
      }}
      onCommit={handleSlotSpeechCommit}
      onDismiss={() => setSlotSpeechOpen(false)}
    />
  </>
  );
}

const styles = skinned(StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '90%',
    width: '100%',
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    overflow: 'hidden',
  },
  scroll: {
    flexGrow: 0,
    flexShrink: 1,
    width: '100%',
  },
  scrollContent: {
    flexGrow: 1,
  },
  card: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 8,
    gap: 14,
  },
  heading: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111',
  },
  templatePickRow: {
    gap: 8,
  },
  templatePickLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  collectTxBadge: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    fontSize: 14,
    fontWeight: '700',
    color: '#065f46',
    backgroundColor: '#d1fae5',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    overflow: 'hidden',
  },
  followLinkRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  followLinkButton: {
    borderWidth: 1,
    borderColor: '#94a3b8',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: '#fff',
  },
  followLinkButtonText: {
    color: '#334155',
    fontWeight: '600',
    fontSize: 13,
  },
  followLinkHint: {
    fontSize: 13,
    color: '#64748b',
    lineHeight: 18,
  },
  templatePickButton: {
    borderWidth: 1,
    borderColor: '#2563eb',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#eff6ff',
    gap: 2,
  },
  templatePickButtonText: {
    color: '#1d4ed8',
    fontWeight: '700',
    fontSize: 16,
  },
  templatePickHint: {
    color: '#64748b',
    fontSize: 12,
  },
  templatePickerSubHint: {
    color: '#6b7280',
    fontSize: 13,
    lineHeight: 18,
  },
  templatePickerItemSelected: {
    color: '#2563eb',
    fontWeight: '700',
  },
  /* STAMP_PREVIEW_ZOOM_BADGE — 손잡이 쪽 상단(왼손=좌, 오른손=우) */
  previewWrap: {
    position: 'relative',
  },
  zoomEditBadge: {
    position: 'absolute',
    top: 8,
    width: 44,
    height: 44,
    backgroundColor: 'transparent',
  },
  zoomEditBadgeLeft: {
    left: 8,
  },
  zoomEditBadgeRight: {
    right: 8,
  },
  photoActionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  privacyBlurBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    minHeight: 36,
    justifyContent: 'center',
  },
  privacyBlurBtnText: {
    color: '#1d4ed8',
    fontSize: 14,
    fontWeight: '600',
  },
  ocrFillBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#f0fdfa',
    borderWidth: 1,
    borderColor: '#99f6e4',
    minHeight: 36,
    justifyContent: 'center',
  },
  ocrFillBtnText: {
    color: '#0f766e',
    fontSize: 14,
    fontWeight: '600',
  },
  viewerPreparingOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderRadius: 8,
  },
  imageViewerRoot: {
    flex: 1,
  },
  imageViewerOverlay: {
    flex: 1,
    backgroundColor: '#000',
  },
  imageViewerActionBar: {
    position: 'absolute',
    bottom: 108,
    zIndex: 2,
    gap: 8,
  },
  imageViewerActionBarLeft: {
    left: 20,
    alignItems: 'flex-start',
  },
  imageViewerActionBarRight: {
    right: 20,
    alignItems: 'flex-end',
  },
  imageViewerCloseButton: {
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  imageViewerApplyButton: {
    backgroundColor: 'rgba(37, 99, 235, 0.92)',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    minWidth: 56,
    alignItems: 'center',
  },
  imageViewerApplyButtonDisabled: {
    opacity: 0.7,
  },
  imageViewerApplyText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 15,
  },
  imageViewerCloseText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 15,
  },
  imageViewerContent: {
    flex: 1,
    width: '100%',
    paddingTop: 48,
    paddingBottom: 168,
  },
  imageViewerDeleteBar: {
    position: 'absolute',
    bottom: 40,
    left: 20,
    right: 20,
  },
  imageViewerDeleteButton: {
    backgroundColor: 'rgba(220, 38, 38, 0.92)',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  imageViewerDeleteButtonDisabled: {
    opacity: 0.7,
  },
  imageViewerDeleteText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 16,
  },
  siteField: {
    gap: 8,
  },
  siteLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#222',
  },
  floorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  floorChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#f3f4f6',
  },
  floorChipSelected: {
    backgroundColor: '#2563eb',
  },
  floorChipText: {
    fontSize: 13,
    color: '#374151',
    fontWeight: '500',
  },
  floorChipTextSelected: {
    color: '#fff',
  },
  siteInput: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    backgroundColor: '#fff',
    color: '#111',
  },
  folderInputRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  folderInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    backgroundColor: '#fff',
    color: '#111',
  },
  folderPickButton: {
    borderWidth: 1,
    borderColor: '#2563eb',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#eff6ff',
  },
  folderPickButtonText: {
    color: '#2563eb',
    fontWeight: '700',
    fontSize: 15,
  },
  folderPickerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 24,
  },
  folderPickerCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    maxHeight: '70%',
    gap: 12,
  },
  folderPickerTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#111',
  },
  folderPickerLoading: {
    marginVertical: 24,
  },
  folderPickerList: {
    maxHeight: 320,
  },
  folderPickerItem: {
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#e5e7eb',
  },
  folderPickerItemText: {
    fontSize: 16,
    color: '#111',
  },
  folderPickerEmpty: {
    color: '#6b7280',
    fontSize: 14,
    paddingVertical: 16,
    textAlign: 'center',
  },
  folderPickerClose: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  folderPickerCloseText: {
    color: '#374151',
    fontWeight: '600',
    fontSize: 15,
  },
  locationHint: {
    color: '#6b7280',
    fontSize: 12,
    marginTop: 4,
  },
  error: {
    color: '#dc2626',
    fontSize: 13,
  },
  actionsFooter: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: Platform.OS === 'android' ? 56 : 20,
    backgroundColor: '#fff',
  },
  collectSaveHint: {
    paddingHorizontal: 20,
    paddingTop: 6,
    paddingBottom: 2,
    fontSize: 13,
    fontWeight: '700',
    color: '#065f46',
    backgroundColor: '#ecfdf5',
    textAlign: 'center',
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
  },
  cancelButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  cancelText: {
    color: '#374151',
    fontWeight: '600',
  },
  saveButton: {
    flex: 1,
    backgroundColor: '#2563eb',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  saveText: {
    color: '#fff',
    fontWeight: '700',
  },
}));
