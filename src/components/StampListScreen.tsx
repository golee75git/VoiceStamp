import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';

import { openInfoPage } from '../constants/infoUrls';
import { useSpeechInput } from '../hooks/useSpeechInput';
import { confirmAlert } from '../utils/confirmAlert';
import type { CaptureStampForExport } from '../services/exportStampImage';
import {
  DEFAULT_INBOX_EXCEL_FONT_SIZE,
  DEFAULT_INBOX_EXCEL_PREVIEW_WIDTH,
  MAX_INBOX_EXCEL_PREVIEW_WIDTH,
  MIN_INBOX_EXCEL_PREVIEW_WIDTH,
  getInboxExcelFontSize,
  getInboxExcelPreviewWidth,
  inboxExcelFontSizeToPt,
  joinHistoryUploadBlocked,
  sanitizeInboxExcelFontSize,
  sanitizeInboxExcelPreviewWidth,
  setInboxExcelFontSize,
  setInboxExcelPreviewWidth,
  type InboxExcelFontSize,
  type JoinedProjectHistory,
  type OwnedProject,
  type ProjectUploadStatus,
} from '../services/projectCollectSettings';
import { StampSaveModal } from './StampSaveModal';
import { FollowLinkCompareSheet } from './FollowLinkCompareSheet';
import { ExportNameModal } from './ExportNameModal';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const micIcon = require('../../assets/mic-icon.png');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const galleryButton = require('../../assets/gallery.png');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const captureButton = require('../../assets/capture.png');
import { saveStampsAsJpegToGallery } from '../services/exportStampImage';
import {
  loadStampHwpxExport,
  loadStampPdfExport,
  loadStampProjectExport,
  loadStampXlsxExport,
  XLSX_ROW_FILL_MIN,
} from '../services/exportOnDemand';
import { fieldLabelsFromStamp, formatLabeledValue } from '../services/fieldLabels';
import { defaultExportFileNameFromStamp } from '../services/pdfTitleFormat';
import { pickImageFromLibrary, takePhotoWithSystemCamera } from '../services/pickStampImage';
import {
  getLocationSnapshotFromCoords,
  type LocationSnapshot,
} from '../services/locationService';
import {
  DEFAULT_STAMP_LIST_DISPLAY_MODE,
  loadSettingsForScreen,
  type CoordsLabelMode,
  type StampListDisplayMode,
  type StampTextLayout,
  type StampTextSize,
  type WatermarkStyle,
  type TextAlign,
  type CameraHand,
} from '../services/settingsService';
import { stampDisplayTitle } from '../services/stampFloor';
import { stampDisplayPlace } from '../services/stampPlace';
import {
  listStampFieldTemplatesForFilter,
} from '../services/stampFieldTemplates';
import { listStamps, resolveFollowRootId, updateStampTitles } from '../services/stampRepository';
import { scheduleStampThumbs } from '../services/stampThumb';
import { moveStampsToTrash } from '../services/stampTrash';
import {
  discardIncomingAlbumImage,
  resolveImageUri,
  stageIncomingAlbumImage,
} from '../services/fileService';
import type { Stamp } from '../types/stamp';
import { filterStampsByQuery } from '../utils/stampListSearch';
import { StampListThumb } from './StampListThumb';
import { getActiveSkinId, skinned } from '../services/skin';
import { SKIN_LIST_BUTTONS_HEIGHT, SkinListButtons } from './SkinListButtons';

type StampListScreenProps = {
  onBack: () => void;
  onOpenTrash: () => void;
  onOpenSettings: () => void;
  refreshKey: number;
  onChanged: () => void;
  captureStampForExport: CaptureStampForExport;
};

type TemplateListFilter = 'all' | 'unclassified' | string;
const PLACE_FILTER_NONE = '__unplaced__';
/** 'all' | unplaced sentinel | exact placeLabel */
type PlaceListFilter = 'all' | typeof PLACE_FILTER_NONE | string;
const MAX_PLACE_FILTER_CHIPS = 24;
/** Same px chips as inbox Excel. LIST_XLSX_PHOTO_PX */
const LIST_XLSX_PX_PRESETS = [180, 240, 320, 480, 800] as const;

export function StampListScreen({
  onBack,
  onOpenTrash,
  onOpenSettings,
  refreshKey,
  onChanged,
  captureStampForExport,
}: StampListScreenProps) {
  const [stamps, setStamps] = useState<Stamp[]>([]);
  const [uploadStatusById, setUploadStatusById] = useState<Record<string, ProjectUploadStatus>>({});
  const [loading, setLoading] = useState(true);
  const [editingStamp, setEditingStamp] = useState<Stamp | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  /** Bumped only on 「취소」 so Android list rows rebuild outside select mode. */
  const [listBrowseMountKey, setListBrowseMountKey] = useState(0);
  const [pdfUri, setPdfUri] = useState<string | null>(null);
  const [pdfFileName, setPdfFileName] = useState('VoiceStamp');
  const [pdfReportTitle, setPdfReportTitle] = useState('');
  const [pdfBusy, setPdfBusy] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  const [projectBusy, setProjectBusy] = useState(false);
  const [xlsxBusy, setXlsxBusy] = useState(false);
  const [xlsxFill, setXlsxFill] = useState<{ current: number; total: number } | null>(null);
  const [listXlsxPxVisible, setListXlsxPxVisible] = useState(false);
  const [listXlsxPxText, setListXlsxPxText] = useState(String(DEFAULT_INBOX_EXCEL_PREVIEW_WIDTH));
  const [listXlsxFontSize, setListXlsxFontSize] = useState<InboxExcelFontSize>(
    DEFAULT_INBOX_EXCEL_FONT_SIZE,
  );
  const [hwpxBusy, setHwpxBusy] = useState(false);
  const [joinSendBusy, setJoinSendBusy] = useState(false);
  const [joinSendPickerVisible, setJoinSendPickerVisible] = useState(false);
  const [joinSendList, setJoinSendList] = useState<JoinedProjectHistory[]>([]);
  const [joinSendIds, setJoinSendIds] = useState<string[]>([]);
  const [joinSendActiveId, setJoinSendActiveId] = useState<string | null>(null);
  const [joinSendOwned, setJoinSendOwned] = useState<OwnedProject[]>([]);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [bulkTitleVisible, setBulkTitleVisible] = useState(false);
  const [bulkTitleText, setBulkTitleText] = useState('');
  const [bulkTitleBusy, setBulkTitleBusy] = useState(false);
  const [titleTextAlign, setTitleTextAlign] = useState<TextAlign>('left');
  const [memoTextAlign, setMemoTextAlign] = useState<TextAlign>('left');
  const [pdfFilenameIncludeDatetime, setPdfFilenameIncludeDatetime] = useState(true);
  const [pdfShowDatetime, setPdfShowDatetime] = useState(true);
  const [exportFooterDatetime, setExportFooterDatetime] = useState(true);
  const [stampTextLayout, setStampTextLayout] = useState<StampTextLayout>('caption');
  const [stampTextSize, setStampTextSize] = useState<StampTextSize>('medium');
  const [stampListDisplayMode, setStampListDisplayMode] = useState<StampListDisplayMode>(
    DEFAULT_STAMP_LIST_DISPLAY_MODE,
  );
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
  const [cameraHand, setCameraHand] = useState<CameraHand>('right');
  const [importUri, setImportUri] = useState<string | null>(null);
  const [importShotAt, setImportShotAt] = useState<number | null>(null);
  const [importLocationSnapshot, setImportLocationSnapshot] = useState<LocationSnapshot | null>(
    null,
  );
  const [importModalVisible, setImportModalVisible] = useState(false);
  const [importJoinSendWay, setImportJoinSendWay] = useState<'album' | 'shot'>('album');
  const [followUpParent, setFollowUpParent] = useState<Stamp | null>(null);
  const [compareAnchor, setCompareAnchor] = useState<Stamp | null>(null);
  const [albumBusy, setAlbumBusy] = useState(false);
  const [menuVisible, setMenuVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [templateFilter, setTemplateFilter] = useState<TemplateListFilter>('all');
  const [placeFilter, setPlaceFilter] = useState<PlaceListFilter>('all');
  const [templateOptions, setTemplateOptions] = useState<Array<{ id: string; name: string }>>([]);
  const [exportNameModalVisible, setExportNameModalVisible] = useState(false);
  const [draftFileName, setDraftFileName] = useState('');
  const [draftReportTitle, setDraftReportTitle] = useState('');
  const listRef = useRef<FlatList<Stamp>>(null);
  const scrollOffsetRef = useRef(0);
  const scrollAtSelectEnterRef = useRef(0);
  const pendingCancelScrollRef = useRef<number | null>(null);
  const cancelScrollTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const skipRefreshLoadRef = useRef(false);

  const { listening: searchListening, available: searchSpeechAvailable, start: startSearchSpeech, stop: stopSearchSpeech } =
    useSpeechInput({
      onResult: (text) => {
        setSearchQuery(text.trim());
      },
    });

  const handleSearchMicPress = useCallback(async () => {
    if (searchListening) {
      stopSearchSpeech();
      return;
    }
    const started = await startSearchSpeech();
    if (!started) {
      Alert.alert(
        '음성 검색',
        searchSpeechAvailable
          ? '마이크 권한을 허용하거나 잠시 후 다시 시도해 주세요.'
          : '이 기기에서는 음성 검색을 사용할 수 없습니다.',
      );
    }
  }, [searchListening, searchSpeechAvailable, startSearchSpeech, stopSearchSpeech]);

  const restoreListScroll = useCallback(() => {
    const offset = scrollOffsetRef.current;
    requestAnimationFrame(() => {
      listRef.current?.scrollToOffset({ offset, animated: false });
      requestAnimationFrame(() => {
        listRef.current?.scrollToOffset({ offset, animated: false });
      });
    });
  }, []);

  const clearCancelScrollTimers = useCallback(() => {
    for (const timer of cancelScrollTimersRef.current) {
      clearTimeout(timer);
    }
    cancelScrollTimersRef.current = [];
  }, []);

  const applyCancelScroll = useCallback((offset: number) => {
    scrollOffsetRef.current = offset;
    listRef.current?.scrollToOffset({ offset, animated: false });
  }, []);

  const removeStampsKeepScroll = useCallback(
    (ids: string[]) => {
      const trashedIds = new Set(ids);
      setStamps((prev) => prev.filter((stamp) => !trashedIds.has(stamp.id)));
      skipRefreshLoadRef.current = true;
      onChanged();
      restoreListScroll();
    },
    [onChanged, restoreListScroll],
  );

  const load = useCallback(async (options?: { silent?: boolean }) => {
    const silent = options?.silent ?? false;
    if (!silent) {
      setLoading(true);
    }
    try {
      const rows = await listStamps();
      let displayRows = rows;
      try {
        const {
          getUploadStatusMap,
          getHideProjectSyncedFromStampList,
        } = await import('../services/projectCollectSettings');
        const statusMap = await getUploadStatusMap();
        setUploadStatusById(statusMap);
        const hideSynced = await getHideProjectSyncedFromStampList();
        if (hideSynced) {
          displayRows = rows.filter((stamp) => statusMap[stamp.id] !== 'synced');
        }
      } catch {
        setUploadStatusById({});
      }
      setStamps(displayRows);
      scheduleStampThumbs(displayRows, resolveImageUri);
      try {
        setTemplateOptions(await listStampFieldTemplatesForFilter());
      } catch {
        // 칩 목록 실패 시에도 스탬프 목록은 표시
      }
    } finally {
      setLoading(false);
    }
    try {
      const settings = await loadSettingsForScreen();
      setTitleTextAlign(settings.titleTextAlign);
      setMemoTextAlign(settings.memoTextAlign);
      setPdfFilenameIncludeDatetime(settings.pdfFilenameIncludeDatetime);
      setPdfShowDatetime(settings.pdfShowDatetime);
      setExportFooterDatetime(settings.exportFooterDatetime);
      setStampTextLayout(settings.stampTextLayout);
      setStampTextSize(settings.stampTextSize);
      setStampListDisplayMode(settings.stampListDisplayMode);
      setWatermarkStyle(settings.watermarkStyle);
      setCoordsLabel(settings.coordsLabelMode);
      setOverlayOrgName(settings.overlayOrgName);
      setOverlayFooterPhrase(settings.overlayFooterPhrase);
      setOverlayShowOrgName(settings.overlayShowOrgName);
      setOverlayShowFooterPhrase(settings.overlayShowFooterPhrase);
      setTitleFieldLabel(settings.titleFieldLabel);
      setPlaceFieldLabel(settings.placeFieldLabel);
      setMemoFieldLabel(settings.memoFieldLabel);
      setExtra1FieldLabel(settings.extra1FieldLabel);
      setExtra2FieldLabel(settings.extra2FieldLabel);
      setExtra3FieldLabel(settings.extra3FieldLabel);
      setCameraHand(settings.cameraHand);
    } catch {
      // 목록은 이미 표시됨
    }
  }, []);

  useEffect(() => {
    if (skipRefreshLoadRef.current) {
      skipRefreshLoadRef.current = false;
      return;
    }
    load({ silent: refreshKey > 0 });
  }, [load, refreshKey]);

  const templateNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of templateOptions) {
      map.set(item.id, item.name);
    }
    return map;
  }, [templateOptions]);

  const templateChipItems = useMemo(() => {
    const known = new Set(templateOptions.map((item) => item.id));
    const orphans: Array<{ id: string; name: string }> = [];
    for (const stamp of stamps) {
      const id = stamp.templateId;
      if (!id || known.has(id) || orphans.some((item) => item.id === id)) {
        continue;
      }
      orphans.push({ id, name: '삭제된 유형' });
    }
    return [...templateOptions, ...orphans];
  }, [templateOptions, stamps]);

  const placeChipItems = useMemo(() => {
    const counts = new Map<string, number>();
    for (const stamp of stamps) {
      const label = stamp.placeLabel?.trim();
      if (!label) {
        continue;
      }
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko'))
      .slice(0, MAX_PLACE_FILTER_CHIPS)
      .map(([name]) => name);
  }, [stamps]);

  const hasUnplacedStamps = useMemo(
    () => stamps.some((stamp) => !stamp.placeLabel?.trim()),
    [stamps],
  );

  /** Roots that have at least one follow-up in the loaded list (no extra DB query). */
  const rootIdsWithFollowUps = useMemo(() => {
    const ids = new Set<string>();
    for (const stamp of stamps) {
      const parentId = stamp.parentId?.trim();
      if (parentId) {
        ids.add(parentId);
      }
    }
    return ids;
  }, [stamps]);

  const filteredStamps = useMemo(() => {
    let rows = filterStampsByQuery(stamps, searchQuery);
    if (templateFilter === 'unclassified') {
      rows = rows.filter((stamp) => !stamp.templateId);
    } else if (templateFilter !== 'all') {
      rows = rows.filter((stamp) => stamp.templateId === templateFilter);
    }
    if (placeFilter === PLACE_FILTER_NONE) {
      rows = rows.filter((stamp) => !stamp.placeLabel?.trim());
    } else if (placeFilter !== 'all') {
      rows = rows.filter((stamp) => (stamp.placeLabel?.trim() || '') === placeFilter);
    }
    return rows;
  }, [stamps, searchQuery, templateFilter, placeFilter]);

  useEffect(() => {
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [searchQuery, templateFilter, placeFilter]);

  useEffect(() => {
    if (!selecting || selectedIds.size === 0) {
      return;
    }

    const selected = stamps.filter((s) => selectedIds.has(s.id));
    const defaultName = selected[0]
      ? defaultExportFileNameFromStamp(selected[0], pdfFilenameIncludeDatetime)
      : 'VoiceStamp';
    setPdfFileName(defaultName);
    setPdfReportTitle(defaultName);
  }, [selectedIds, stamps, selecting, pdfFilenameIncludeDatetime]);

  useEffect(() => {
    return () => {
      clearCancelScrollTimers();
    };
  }, [clearCancelScrollTimers]);

  const exitSelection = () => {
    if (bulkTitleBusy) {
      return;
    }
    if (searchListening) {
      stopSearchSpeech();
    }
    setBulkTitleVisible(false);
    clearCancelScrollTimers();
    const targetOffset = Math.max(0, scrollAtSelectEnterRef.current);
    scrollOffsetRef.current = targetOffset;
    pendingCancelScrollRef.current = targetOffset;
    setSelecting(false);
    setSelectedIds(new Set());
    setPdfUri(null);
    setPdfFileName('VoiceStamp');
    setPdfReportTitle('');
    setExportNameModalVisible(false);
    // One remount after cancel: clears blank/stale native rows without touching mid-toggle.
    setListBrowseMountKey((key) => key + 1);
    // Header/search chrome layout finishes over several frames — retry enter offset.
    const delaysMs = [0, 32, 80, 160, 280];
    for (const delay of delaysMs) {
      const timer = setTimeout(() => {
        const pending = pendingCancelScrollRef.current;
        if (pending == null) {
          return;
        }
        applyCancelScroll(pending);
        if (delay === delaysMs[delaysMs.length - 1]) {
          pendingCancelScrollRef.current = null;
        }
      }, delay);
      cancelScrollTimersRef.current.push(timer);
    }
    scheduleStampThumbs(stamps, resolveImageUri);
  };

  const openExportNameModal = () => {
    if (searchListening) {
      stopSearchSpeech();
    }
    setDraftFileName(pdfFileName);
    setDraftReportTitle(pdfReportTitle);
    setExportNameModalVisible(true);
  };

  const confirmExportNameModal = () => {
    setPdfFileName(draftFileName.trim() || 'VoiceStamp');
    setPdfReportTitle(draftReportTitle);
    setPdfUri(null);
    setExportNameModalVisible(false);
  };

  const cancelExportNameModal = () => {
    setExportNameModalVisible(false);
  };

  const toggleSelect = (id: string) => {
    setPdfUri(null);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      const wasSelected = next.has(id);
      if (wasSelected) {
        next.delete(id);
      } else {
        next.add(id);
      }
      // Last unchecked: chrome expands; refresh thumbs without remounting list Images.
      if (wasSelected && next.size === 0) {
        queueMicrotask(() => {
          scheduleStampThumbs(stamps, resolveImageUri);
        });
      }
      return next;
    });
  };

  const toggleSelectVisible = () => {
    const visibleIds = filteredStamps.map((stamp) => stamp.id);
    if (visibleIds.length === 0) {
      return;
    }
    setPdfUri(null);
    setSelectedIds((prev) => {
      const allOn = visibleIds.every((id) => prev.has(id));
      const next = new Set(prev);
      if (allOn) {
        for (const id of visibleIds) {
          next.delete(id);
        }
      } else {
        for (const id of visibleIds) {
          next.add(id);
        }
      }
      if (prev.size > 0 && next.size === 0) {
        queueMicrotask(() => {
          scheduleStampThumbs(stamps, resolveImageUri);
        });
      }
      return next;
    });
  };

  const getSelectedStamps = () => stamps.filter((s) => selectedIds.has(s.id));

  const beginSelection = (initialIds?: Set<string>) => {
    if (searchListening) {
      stopSearchSpeech();
    }
    clearCancelScrollTimers();
    pendingCancelScrollRef.current = null;
    scrollAtSelectEnterRef.current = Math.max(0, scrollOffsetRef.current);
    setSelecting(true);
    setPdfUri(null);
    if (initialIds) {
      setSelectedIds(initialIds);
    }
  };

  const handleCardPress = (item: Stamp) => {
    if (selecting) {
      toggleSelect(item.id);
    } else {
      setEditingStamp(item);
    }
  };

  const handleCardLongPress = (item: Stamp) => {
    if (!selecting) {
      beginSelection(new Set([item.id]));
      return;
    }
    toggleSelect(item.id);
  };

  const handleCreatePdf = async () => {
    const selected = getSelectedStamps();
    if (selected.length === 0) return;

    setPdfBusy(true);
    try {
      const { createStampsPdf } = await loadStampPdfExport();
      const uri = await createStampsPdf(selected, pdfFileName, pdfReportTitle);
      setPdfUri(uri);
      Alert.alert('PDF 생성 완료', '저장 또는 공유 버튼을 눌러주세요.');
    } catch (e) {
      Alert.alert(
        'PDF 생성 실패',
        e instanceof Error ? e.message : '알 수 없는 오류가 발생했습니다.',
      );
    } finally {
      setPdfBusy(false);
    }
  };

  const handleSavePdf = async () => {
    if (!pdfUri) return;

    setPdfBusy(true);
    try {
      const { savePdf } = await loadStampPdfExport();
      await savePdf(pdfUri, pdfFileName);
    } catch (e) {
      Alert.alert(
        'PDF 저장 실패',
        e instanceof Error ? e.message : '알 수 없는 오류가 발생했습니다.',
      );
    } finally {
      setPdfBusy(false);
    }
  };

  const handleSharePdf = async () => {
    if (!pdfUri) return;

    setPdfBusy(true);
    try {
      const { sharePdf } = await loadStampPdfExport();
      await sharePdf(pdfUri, pdfFileName);
    } catch (e) {
      Alert.alert(
        'PDF 공유 실패',
        e instanceof Error ? e.message : '알 수 없는 오류가 발생했습니다.',
      );
    } finally {
      setPdfBusy(false);
    }
  };

  const handleSaveImages = async () => {
    const selected = getSelectedStamps();
    if (selected.length === 0) {
      return;
    }

    setImageBusy(true);
    try {
      const exportOptions = {
        titleAlign: titleTextAlign,
        memoAlign: memoTextAlign,
        showDatetime: pdfShowDatetime,
        showFooterDatetime: exportFooterDatetime,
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
      };
      const { saved, failed } = await saveStampsAsJpegToGallery(
        selected,
        exportOptions,
        pdfFileName,
        captureStampForExport,
        pdfFilenameIncludeDatetime,
      );

      if (saved === 0) {
        Alert.alert('이미지 저장 실패', '선택한 스탬프를 저장하지 못했습니다.');
        return;
      }

      const failPart = failed > 0 ? `\n${failed}장은 실패했습니다.` : '';
      Alert.alert(
        '이미지 저장 완료',
        Platform.OS === 'web'
          ? `${saved}장을 다운로드했습니다.${failPart}`
          : `${saved}장을 갤러리 VoiceStamp 앨범에 저장했습니다.${failPart}`,
      );
    } catch (e) {
      Alert.alert(
        '이미지 저장 실패',
        e instanceof Error ? e.message : '알 수 없는 오류가 발생했습니다.',
      );
    } finally {
      setImageBusy(false);
    }
  };

  const exportBusy = pdfBusy || imageBusy || projectBusy || xlsxBusy || hwpxBusy || joinSendBusy || bulkTitleBusy;

  const handleShareProject = async () => {
    const selected = getSelectedStamps();
    if (selected.length === 0) {
      return;
    }

    setProjectBusy(true);
    try {
      // PDF는 넣지 않음 — 생성 비용이 커서 ZIP은 이미지·manifest만 포함. PDF는 목록 「PDF」로 별도 저장.
      const { createStampsProjectZip, shareProjectZip } = await loadStampProjectExport();
      const result = await createStampsProjectZip(
        selected,
        pdfFileName,
        pdfReportTitle,
        { includePdf: false },
      );
      await shareProjectZip(result);
      Alert.alert(
        '프로젝트 저장 완료',
        Platform.OS === 'web'
          ? 'ZIP(사진·메타)을 다운로드했습니다. PC /report 에서 편집·PDF 인쇄할 수 있습니다.'
          : '프로젝트 ZIP(사진·메타)을 공유했습니다. PC voicestamp-gilt.vercel.app/report 에서 편집하세요. PDF는 목록 「PDF」로 따로 저장합니다.',
      );
    } catch (e) {
      Alert.alert(
        '프로젝트 저장 실패',
        e instanceof Error ? e.message : '알 수 없는 오류가 발생했습니다.',
      );
    } finally {
      setProjectBusy(false);
    }
  };

  const handleShareXlsx = async () => {
    const selected = getSelectedStamps();
    if (selected.length === 0) {
      return;
    }
    const [lastWidth, lastFont] = await Promise.all([
      getInboxExcelPreviewWidth(),
      getInboxExcelFontSize(),
    ]);
    setListXlsxPxText(String(lastWidth));
    setListXlsxFontSize(lastFont);
    setListXlsxPxVisible(true);
  };

  const closeListXlsxPxSheet = () => {
    if (xlsxBusy) {
      return;
    }
    setListXlsxPxVisible(false);
  };

  const runShareXlsxWithPx = async (widthPx: number, fontSize: InboxExcelFontSize) => {
    const selected = getSelectedStamps();
    if (selected.length === 0) {
      return;
    }

    setXlsxBusy(true);
    const useFill = selected.length >= XLSX_ROW_FILL_MIN;
    if (useFill) setXlsxFill({ current: 0, total: selected.length });
    try {
      const { createStampsXlsx, shareStampsXlsx } = await loadStampXlsxExport();
      const result = await createStampsXlsx(selected, pdfFileName, {
        previewWidthPx: widthPx,
        fontSizePt: inboxExcelFontSizeToPt(fontSize),
        onRowFill: useFill
          ? (done, total) => {
              setXlsxFill({ current: done, total });
            }
          : undefined,
      });
      await shareStampsXlsx(result);
      Alert.alert(
        '엑셀 저장 완료',
        Platform.OS === 'web'
          ? 'XLSX 파일을 다운로드했습니다. PC Excel에서 제목·메모·층을 편집할 수 있습니다.'
          : '엑셀을 앱 폴더에 저장했습니다. PC Excel에서 제목·메모·층을 편집할 수 있습니다.',
      );
    } catch (e) {
      Alert.alert(
        '엑셀 저장 실패',
        e instanceof Error ? e.message : '알 수 없는 오류가 발생했습니다.',
      );
    } finally {
      setXlsxFill(null);
      setXlsxBusy(false);
    }
  };

  const confirmListXlsxPxSheet = () => {
    const widthPx = sanitizeInboxExcelPreviewWidth(listXlsxPxText);
    const fontSize = sanitizeInboxExcelFontSize(listXlsxFontSize);
    setListXlsxPxVisible(false);
    void (async () => {
      await setInboxExcelPreviewWidth(widthPx);
      await setInboxExcelFontSize(fontSize);
      await runShareXlsxWithPx(widthPx, fontSize);
    })();
  };

  const handleShareHwpx = async () => {
    const selected = getSelectedStamps();
    if (selected.length === 0) {
      return;
    }

    setHwpxBusy(true);
    try {
      const { createStampsHwpx, shareStampsHwpx } = await loadStampHwpxExport();
      const result = await createStampsHwpx(selected, pdfFileName, pdfReportTitle);
      await shareStampsHwpx(result);
      Alert.alert(
        'HWPX 저장 완료',
        Platform.OS === 'web'
          ? 'HWPX 파일을 다운로드했습니다. PC에서 한컴오피스 등으로 열어 편집할 수 있습니다.'
          : 'HWPX 파일을 공유했습니다. PC로 보낸 뒤 한컴오피스 등에서 편집할 수 있습니다.',
      );
    } catch (e) {
      Alert.alert(
        'HWPX 저장 실패',
        e instanceof Error ? e.message : '알 수 없는 오류가 발생했습니다.',
      );
    } finally {
      setHwpxBusy(false);
    }
  };

  const handlePickFromLibrary = async () => {
    if (albumBusy || selecting) {
      return;
    }

    setAlbumBusy(true);
    let heldUri: string | null = null;
    try {
      const picked = await pickImageFromLibrary();
      if (!picked) {
        return;
      }

      heldUri = await stageIncomingAlbumImage(picked.uri);

      let snapshot: LocationSnapshot | null = null;
      if (picked.latitude != null && picked.longitude != null) {
        snapshot = await getLocationSnapshotFromCoords(picked.latitude, picked.longitude);
        if (!snapshot) {
          snapshot = {
            latitude: picked.latitude,
            longitude: picked.longitude,
            placeLabel: null,
          };
        }
      }

      setFollowUpParent(null);
      setImportJoinSendWay('album');
      setImportLocationSnapshot(snapshot);
      setImportShotAt(picked.shotAt);
      setImportUri(heldUri);
      setImportModalVisible(true);
      heldUri = null;
    } catch (e) {
      void discardIncomingAlbumImage(heldUri);
      Alert.alert(
        '앨범',
        e instanceof Error ? e.message : '앨범에서 선택하지 못했습니다.',
      );
    } finally {
      setAlbumBusy(false);
    }
  };

  const openFollowUpCreate = useCallback(
    async (parent: Stamp, mode: 'camera' | 'album') => {
      if (albumBusy) {
        return;
      }
      const rootParent = stamps.find((s) => s.id === resolveFollowRootId(parent)) ?? parent;
      setEditingStamp(null);
      setAlbumBusy(true);
      let heldUri: string | null = null;
      try {
        if (mode === 'camera') {
          const photo = await takePhotoWithSystemCamera();
          if (!photo?.uri) {
            return;
          }
          setFollowUpParent(rootParent);
          setImportJoinSendWay('shot');
          setImportLocationSnapshot(null);
          setImportShotAt(photo.shotAt);
          setImportUri(photo.uri);
          setImportModalVisible(true);
          return;
        }

        const picked = await pickImageFromLibrary();
        if (!picked) {
          return;
        }
        heldUri = await stageIncomingAlbumImage(picked.uri);
        let snapshot: LocationSnapshot | null = null;
        if (picked.latitude != null && picked.longitude != null) {
          snapshot = await getLocationSnapshotFromCoords(picked.latitude, picked.longitude);
          if (!snapshot) {
            snapshot = {
              latitude: picked.latitude,
              longitude: picked.longitude,
              placeLabel: null,
            };
          }
        }
        setFollowUpParent(rootParent);
        setImportJoinSendWay('album');
        setImportLocationSnapshot(snapshot);
        setImportShotAt(picked.shotAt);
        setImportUri(heldUri);
        setImportModalVisible(true);
        heldUri = null;
      } catch (e) {
        void discardIncomingAlbumImage(heldUri);
        Alert.alert(
          mode === 'camera' ? '이음 촬영' : '앨범 이음',
          e instanceof Error ? e.message : '이음 사진을 준비하지 못했습니다.',
        );
      } finally {
        setAlbumBusy(false);
      }
    },
    [albumBusy, stamps],
  );

  const handleOpenJoinSendPicker = async () => {
    if (Platform.OS === 'web') {
      Alert.alert('사업으로 보내기', 'Android 앱에서만 올릴 수 있습니다.');
      return;
    }
    const ids = [...selectedIds];
    if (ids.length === 0) {
      return;
    }
    try {
      const { getProjectJoin, listJoinedProjectHistory, listOwnedProjects } = await import(
        '../services/projectCollectSettings'
      );
      const [history, currentJoin, owned] = await Promise.all([
        listJoinedProjectHistory(),
        getProjectJoin(),
        listOwnedProjects(),
      ]);
      if (history.length === 0) {
        Alert.alert(
          '사업으로 보내기',
          '참여한 사업이 없습니다. 사업 취합에서 먼저 참여해 주세요.',
        );
        return;
      }
      setJoinSendIds(ids);
      setJoinSendList(history);
      setJoinSendActiveId(currentJoin?.projectId ?? null);
      setJoinSendOwned(owned);
      setJoinSendPickerVisible(true);
    } catch (e) {
      Alert.alert('사업으로 보내기', e instanceof Error ? e.message : '실패');
    }
  };

  const handlePickJoinForSend = (item: JoinedProjectHistory) => {
    const ids = joinSendIds;
    if (ids.length === 0) {
      setJoinSendPickerVisible(false);
      return;
    }
    if (joinHistoryUploadBlocked(item, joinSendOwned).blocked) {
      Alert.alert(
        '사업으로 보내기',
        '종료되었거나 보관이 끝난 사업에는 올리지 않습니다.',
      );
      return;
    }
    setJoinSendPickerVisible(false);
    void (async () => {
      try {
        const { getProjectJoin, markJoinedProjectEnded } = await import(
          '../services/projectCollectSettings'
        );
        const { apiLookupProject, mapProjectApiError } = await import(
          '../services/projectCollectApi'
        );
        const { isProjectGoneApiError } = await import('../services/joinEndedNotice');
        const { isProjectUploadQueueIdle, queueStampsToCurrentJoin } = await import(
          '../services/projectUploadQueue'
        );
        const { connectJoinForSend } = await import('../services/joinStampSend');
        try {
          await apiLookupProject(item.projectId);
        } catch (e) {
          if (isProjectGoneApiError(e)) {
            await markJoinedProjectEnded(item.projectId);
          }
          Alert.alert('사업으로 보내기', mapProjectApiError(e));
          return;
        }
        const current = await getProjectJoin();
        if (current && current.projectId !== item.projectId && !isProjectUploadQueueIdle()) {
          Alert.alert('사업으로 보내기', '아직 올리는 중이니 잠시 후 다시 시도해 주세요.');
          return;
        }
        const runQueue = async () => {
          setJoinSendBusy(true);
          try {
            await connectJoinForSend(item);
            const join = await getProjectJoin();
            if (!join || join.projectId !== item.projectId || !join.uploadCode) {
              Alert.alert(
                '사업으로 보내기',
                '이 사업에 연결되지 않았습니다. 사업 취합에서 참여한 뒤 다시 시도해 주세요.',
              );
              return;
            }
            await queueStampsToCurrentJoin(ids);
            exitSelection();
            await load();
            Alert.alert(
              '사업으로 보내기',
              `${ids.length}장을 「${item.name}」으로 올리는 중입니다.`,
            );
          } catch (e) {
            Alert.alert('사업으로 보내기', e instanceof Error ? e.message : '실패');
          } finally {
            setJoinSendBusy(false);
          }
        };
        if (current && current.projectId !== item.projectId) {
          Alert.alert(
            '사업 연결',
            '지금 ' + current.name + '에 연결되어 있습니다. ' + item.name + '로 바꿀까요?',
            [
              { text: '유지', style: 'cancel' },
              { text: '바꾸기', onPress: () => void runQueue() },
            ],
          );
          return;
        }
        await runQueue();
      } catch (e) {
        Alert.alert('사업으로 보내기', e instanceof Error ? e.message : '실패');
      }
    })();
  };

  const handleDeleteSelected = () => {
    void (async () => {
      const selected = getSelectedStamps();
      if (selected.length === 0) {
        return;
      }

      const confirmed = await confirmAlert(
        '휴지통으로 이동',
        `선택한 ${selected.length}개 스탬프를 휴지통으로 옮깁니다.`,
        { confirmText: '삭제', destructive: true },
      );
      if (!confirmed) {
        return;
      }

      setDeleteBusy(true);
      try {
        const idsToTrash = [...selectedIds];
        const moved = await moveStampsToTrash(idsToTrash);
        if (moved === 0) {
          Alert.alert('삭제 실패', '스탬프를 찾을 수 없습니다.');
          return;
        }
        exitSelection();
        removeStampsKeepScroll(idsToTrash);
      } catch (e) {
        Alert.alert(
          '삭제 실패',
          e instanceof Error ? e.message : '알 수 없는 오류가 발생했습니다.',
        );
      } finally {
        setDeleteBusy(false);
      }
    })();
  };

  const openBulkTitle = () => {
    const selected = getSelectedStamps();
    if (selected.length === 0 || exportBusy) {
      return;
    }
    const first = selected[0].title.trim();
    const same = selected.every((stamp) => stamp.title.trim() === first);
    setBulkTitleText(same ? first.slice(0, 80) : '');
    setBulkTitleVisible(true);
  };

  const closeBulkTitle = () => {
    if (bulkTitleBusy) {
      return;
    }
    setBulkTitleVisible(false);
  };

  const confirmBulkTitle = () => {
    void (async () => {
      const selected = getSelectedStamps();
      if (selected.length === 0 || bulkTitleBusy) {
        return;
      }
      const nextTitle = bulkTitleText.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 80);
      if (selected.every((stamp) => stamp.title === nextTitle)) {
        setBulkTitleVisible(false);
        return;
      }
      setBulkTitleBusy(true);
      try {
        const ids = selected.map((stamp) => stamp.id);
        const updated = await updateStampTitles(ids, nextTitle);
        if (updated === 0) {
          Alert.alert('제목 바꾸기', '바꾼 사진이 없습니다.');
          return;
        }
        const idSet = new Set(ids);
        const now = Date.now();
        setStamps((prev) =>
          prev.map((stamp) =>
            idSet.has(stamp.id) ? { ...stamp, title: nextTitle, updatedAt: now } : stamp,
          ),
        );
        setPdfUri(null);
        setBulkTitleVisible(false);
        onChanged();
        Alert.alert('제목 바꾸기', `${updated}장의 제목을 바꿨습니다.`);
      } catch (e) {
        Alert.alert(
          '제목 바꾸기',
          e instanceof Error ? e.message : '제목을 바꾸지 못했습니다.',
        );
      } finally {
        setBulkTitleBusy(false);
      }
    })();
  };

  const selectedCount = selectedIds.size;
  const hasSearchQuery = searchQuery.trim().length > 0;
  const hasTemplateFilter = templateFilter !== 'all';
  const hasPlaceFilter = placeFilter !== 'all';
  const hasListFilters = hasTemplateFilter || hasPlaceFilter;
  const selectionCompact = selecting && selectedCount > 0;
  const visibleIds = filteredStamps.map((stamp) => stamp.id);
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));
  // Gallery bar floats over the list. The export bar is in normal flow, so that inset would leave a gray band.
  const reserveOverlayBar = !selecting;
  const { width } = useWindowDimensions();
  const numColumns = width >= 600 ? 2 : 1;
  const isGrid = numColumns > 1;

  const closeMenu = () => setMenuVisible(false);

  return (
    <View style={styles.container}>
      {menuVisible ? (
        <Pressable style={styles.menuBackdrop} onPress={closeMenu} accessibilityLabel="메뉴 닫기" />
      ) : null}
      <View
        style={[styles.header, selectionCompact && styles.headerCompact]}
      >
        <View style={styles.headerRow}>
          <View style={styles.headerTitleGroup}>
            <Text style={styles.title}>
              {selectionCompact ? `${selectedCount}개 선택` : '저장 목록'}
            </Text>
          </View>
          <View style={styles.headerActions}>
            {selecting ? (
              <>
                <Pressable
                  onPress={toggleSelectVisible}
                  disabled={filteredStamps.length === 0}
                  accessibilityLabel={
                    allVisibleSelected ? '목록에 나온 사진 고름 해제' : '목록에 나온 사진 모두 고르기'
                  }
                >
                  <Text style={styles.actionText}>{allVisibleSelected ? '해제' : '전체'}</Text>
                </Pressable>
                <Pressable onPress={exitSelection}>
                  <Text style={styles.actionText}>취소</Text>
                </Pressable>
              </>
            ) : (
              stamps.length > 0 && (
                <Pressable
                  onPress={() => {
                    beginSelection();
                  }}
                >
                  <Text style={styles.actionText}>선택</Text>
                </Pressable>
              )
            )}
            {!selectionCompact ? (
              <Pressable
                style={styles.menuButton}
                onPress={() => setMenuVisible((visible) => !visible)}
                accessibilityLabel="더보기 메뉴"
              >
                <Text style={styles.menuButtonText}>⋮</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
        {!selecting ? (
          <View style={styles.searchRow}>
            <Pressable
              style={[styles.searchMicButton, searchListening && styles.searchMicButtonActive]}
              onPress={handleSearchMicPress}
              accessibilityLabel={searchListening ? '음성 검색 중지' : '음성으로 제목·메모 검색'}
            >
              {searchListening ? (
                <Text style={styles.searchMicDot}>●</Text>
              ) : (
                <Image source={micIcon} style={styles.searchMicIcon} resizeMode="contain" />
              )}
            </Pressable>
            <TextInput
              style={styles.searchInput}
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="제목·메모 검색"
              returnKeyType="search"
              autoCorrect={false}
              autoCapitalize="none"
              clearButtonMode="while-editing"
              accessibilityLabel="제목과 메모 검색"
            />
            {searchQuery.length > 0 && Platform.OS === 'android' ? (
              <Pressable
                style={styles.searchClearButton}
                onPress={() => setSearchQuery('')}
                accessibilityLabel="검색어 지우기"
              >
                <Text style={styles.searchClearText}>✕</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        {!selecting ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.templateChipScroll}
            contentContainerStyle={styles.templateChipRow}
            accessibilityLabel="저장 유형 필터"
          >
            <Pressable
              style={[styles.templateChip, templateFilter === 'all' && styles.templateChipActive]}
              onPress={() => setTemplateFilter('all')}
              accessibilityRole="button"
              accessibilityState={{ selected: templateFilter === 'all' }}
              accessibilityLabel="전체 유형"
            >
              <Text
                style={[
                  styles.templateChipText,
                  templateFilter === 'all' && styles.templateChipTextActive,
                ]}
              >
                전체
              </Text>
            </Pressable>
            {templateChipItems.map((item) => {
              const selected = templateFilter === item.id;
              return (
                <Pressable
                  key={item.id}
                  style={[styles.templateChip, selected && styles.templateChipActive]}
                  onPress={() => setTemplateFilter(item.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${item.name} 유형만 보기`}
                >
                  <Text
                    style={[styles.templateChipText, selected && styles.templateChipTextActive]}
                    numberOfLines={1}
                  >
                    {item.name}
                  </Text>
                </Pressable>
              );
            })}
            <Pressable
              style={[
                styles.templateChip,
                templateFilter === 'unclassified' && styles.templateChipActive,
              ]}
              onPress={() => setTemplateFilter('unclassified')}
              accessibilityRole="button"
              accessibilityState={{ selected: templateFilter === 'unclassified' }}
              accessibilityLabel="미분류만 보기"
            >
              <Text
                style={[
                  styles.templateChipText,
                  templateFilter === 'unclassified' && styles.templateChipTextActive,
                ]}
              >
                미분류
              </Text>
            </Pressable>
          </ScrollView>
        ) : null}
        {!selecting && (placeChipItems.length > 0 || hasUnplacedStamps) ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.templateChipScroll}
            contentContainerStyle={styles.templateChipRow}
            accessibilityLabel="장소 필터"
          >
            <Pressable
              style={[styles.templateChip, placeFilter === 'all' && styles.templateChipActive]}
              onPress={() => setPlaceFilter('all')}
              accessibilityRole="button"
              accessibilityState={{ selected: placeFilter === 'all' }}
              accessibilityLabel="전체 장소"
            >
              <Text
                style={[
                  styles.templateChipText,
                  placeFilter === 'all' && styles.templateChipTextActive,
                ]}
              >
                장소 전체
              </Text>
            </Pressable>
            {placeChipItems.map((name) => {
              const selected = placeFilter === name;
              return (
                <Pressable
                  key={name}
                  style={[styles.templateChip, selected && styles.templateChipActive]}
                  onPress={() => setPlaceFilter(name)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${name} 장소만 보기`}
                >
                  <Text
                    style={[styles.templateChipText, selected && styles.templateChipTextActive]}
                    numberOfLines={1}
                  >
                    {name}
                  </Text>
                </Pressable>
              );
            })}
            {hasUnplacedStamps ? (
              <Pressable
                style={[
                  styles.templateChip,
                  placeFilter === PLACE_FILTER_NONE && styles.templateChipActive,
                ]}
                onPress={() => setPlaceFilter(PLACE_FILTER_NONE)}
                accessibilityRole="button"
                accessibilityState={{ selected: placeFilter === PLACE_FILTER_NONE }}
                accessibilityLabel="장소 없는 항목만 보기"
              >
                <Text
                  style={[
                    styles.templateChipText,
                    placeFilter === PLACE_FILTER_NONE && styles.templateChipTextActive,
                  ]}
                >
                  장소 없음
                </Text>
              </Pressable>
            ) : null}
          </ScrollView>
        ) : null}
        {menuVisible && !selectionCompact ? (
          <View style={styles.menuCard}>
            <Pressable
              style={styles.menuItem}
              onPress={() => {
                closeMenu();
                onOpenTrash();
              }}
            >
              <Text style={styles.menuItemText}>휴지통</Text>
            </Pressable>
            <Pressable
              style={styles.menuItem}
              onPress={() => {
                closeMenu();
                onOpenSettings();
              }}
            >
              <Text style={styles.menuItemText}>설정</Text>
            </Pressable>
            <Pressable
              style={styles.menuItem}
              onPress={() => {
                closeMenu();
                void openInfoPage('/help');
              }}
            >
              <Text style={styles.menuItemText}>도움말</Text>
            </Pressable>
          </View>
        ) : null}
        {!selecting ? (
          <>
            <Text style={styles.countLine}>
              {hasSearchQuery || hasListFilters ? (
                <>
                  표시 <Text style={styles.countNumber}>{filteredStamps.length}</Text>개 · 전체{' '}
                  <Text style={styles.countNumber}>{stamps.length}</Text>개
                </>
              ) : (
                <>
                  전체 <Text style={styles.countNumber}>{stamps.length}</Text>개
                </>
              )}
            </Text>
            <View style={styles.hintRow}>
              <Text style={styles.hintIcon}>ⓘ</Text>
              <Text style={styles.hint}>항목을 길게 눌러 선택하거나 내보낼 수 있습니다.</Text>
            </View>
          </>
        ) : null}
        {selecting && !selectionCompact ? (
          <View style={styles.hintRow}>
            <Text style={styles.hintIcon}>ⓘ</Text>
            <Text style={styles.hint}>사진을 탭하거나 길게 눌러 선택하세요.</Text>
          </View>
        ) : null}
      </View>

      <View style={[styles.listArea, reserveOverlayBar && styles.listAreaWithBottomBar]}>
        {loading ? (
          <View style={styles.centered}>
            <ActivityIndicator size="large" />
          </View>
        ) : stamps.length === 0 ? (
          <View style={styles.centered}>
            <Text style={styles.empty}>저장된 스탬프가 없습니다.</Text>
          </View>
        ) : filteredStamps.length === 0 ? (
          <View style={styles.centered}>
            <Text style={styles.empty}>
              {hasSearchQuery
                ? '검색 결과가 없습니다.'
                : hasTemplateFilter
                  ? '이 유형으로 저장된 항목이 없습니다.'
                  : hasPlaceFilter
                    ? '이 장소로 저장된 항목이 없습니다.'
                    : '표시할 항목이 없습니다.'}
            </Text>
          </View>
        ) : (
          <FlatList
            ref={listRef}
            key={`${numColumns}-${listBrowseMountKey}`}
            data={filteredStamps}
            keyExtractor={(item) => item.id}
            numColumns={numColumns}
            columnWrapperStyle={isGrid ? styles.columnWrapper : undefined}
            contentContainerStyle={[styles.list, reserveOverlayBar && styles.listWithBottomBar, getActiveSkinId() ? { paddingBottom: 75 + SKIN_LIST_BUTTONS_HEIGHT } : null]}
            extraData={`${selecting}:${selectedIds.size}:${templateFilter}:${placeFilter}:${[...selectedIds].join(',')}`}
            initialNumToRender={8}
            maxToRenderPerBatch={6}
            windowSize={5}
            // 선택 UI·하단바 토글 후 Android clipped 뷰가 흰 썸네일로 남는 경우 방지
            removeClippedSubviews={false}
            onScroll={(event) => {
              scrollOffsetRef.current = event.nativeEvent.contentOffset.y;
            }}
            onContentSizeChange={() => {
              const pending = pendingCancelScrollRef.current;
              if (pending == null) {
                return;
              }
              applyCancelScroll(pending);
            }}
            scrollEventThrottle={16}
            renderItem={({ item }) => {
              const isSelected = selectedIds.has(item.id);
              const labels = fieldLabelsFromStamp(item);
              const typeLabel = item.templateId
                ? templateNameById.get(item.templateId) ?? '삭제된 유형'
                : '미분류';
              const baseTitle = stampDisplayTitle(item, pdfShowDatetime);
              const isFollowRoot = !item.parentId && rootIdsWithFollowUps.has(item.id);
              let titleForList = baseTitle.trim();
              // Display-only: older "(후속)" suffix reads as "(이음)" without rewriting DB.
              titleForList = titleForList.replace(/\(후속\)\s*$/, '(이음)');
              if (isFollowRoot && !/\((처음|원본)\)\s*$/.test(titleForList)) {
                titleForList = `${titleForList} (처음)`;
              }
              const displayTitle =
                formatLabeledValue(labels.titleFieldLabel, titleForList) ||
                `(${labels.titleFieldLabel} 없음)`;
              const linkTypePrefix = item.parentId
                ? '이음 · '
                : isFollowRoot
                  ? '처음 · '
                  : '';
              const showFullMeta = stampListDisplayMode === 'full';
              const displayPlace = showFullMeta
                ? formatLabeledValue(labels.placeFieldLabel, stampDisplayPlace(item) ?? '')
                : '';
              const displayMemo = showFullMeta
                ? formatLabeledValue(labels.memoFieldLabel, item.memo)
                : '';
              const displayExtra1 = showFullMeta
                ? formatLabeledValue(labels.extra1FieldLabel, item.extra1 ?? '')
                : '';
              const displayExtra2 = showFullMeta
                ? formatLabeledValue(labels.extra2FieldLabel, item.extra2 ?? '')
                : '';
              const displayExtra3 = showFullMeta
                ? formatLabeledValue(labels.extra3FieldLabel, item.extra3 ?? '')
                : '';
              return (
                <Pressable
                  style={[
                    styles.card,
                    isGrid && styles.cardGrid,
                    selecting && styles.cardSelectChrome,
                    selecting && isSelected && styles.cardSelected,
                  ]}
                  onPress={() => handleCardPress(item)}
                  onLongPress={() => handleCardLongPress(item)}
                  delayLongPress={400}
                >
                  {selecting ? (
                    <View style={isGrid ? styles.checkboxGrid : styles.checkboxCol}>
                      <View
                        style={[
                          styles.checkboxInner,
                          isSelected && styles.checkboxChecked,
                        ]}
                      >
                        {isSelected && <Text style={styles.checkmark}>✓</Text>}
                      </View>
                    </View>
                  ) : null}
                  <StampListThumb
                    id={item.id}
                    imagePath={item.imagePath}
                    lockOriginal={selecting}
                    style={isGrid ? styles.thumbnailGrid : styles.thumbnail}
                  />
                  <View style={styles.meta}>
                    <Text style={[styles.cardTitle, { textAlign: titleTextAlign }]} numberOfLines={1}>
                      {displayTitle}
                    </Text>
                    <View style={styles.cardTypeRow}>
                      <Text style={styles.cardTypeLabel} numberOfLines={1}>
                        {`${linkTypePrefix}${typeLabel}`}
                      </Text>
                      {uploadStatusById[item.id] === 'synced' ? (
                        <Text style={styles.collectBadgeOk}>전송</Text>
                      ) : null}
                      {uploadStatusById[item.id] === 'failed' ? (
                        <Text style={styles.collectBadgeFail}>전송 실패</Text>
                      ) : null}
                      {uploadStatusById[item.id] === 'received' ? (
                        <Text style={styles.collectBadgeRecv}>수신</Text>
                      ) : null}
                    </View>
                    {showFullMeta && displayPlace ? (
                      <Text style={styles.cardPlace} numberOfLines={1}>
                        {displayPlace}
                      </Text>
                    ) : null}
                    {showFullMeta && displayExtra1 ? (
                      <Text style={styles.cardPlace} numberOfLines={1}>
                        {displayExtra1}
                      </Text>
                    ) : null}
                    {showFullMeta && displayExtra2 ? (
                      <Text style={styles.cardPlace} numberOfLines={1}>
                        {displayExtra2}
                      </Text>
                    ) : null}
                    {showFullMeta && displayExtra3 ? (
                      <Text style={styles.cardPlace} numberOfLines={1}>
                        {displayExtra3}
                      </Text>
                    ) : null}
                    {showFullMeta && displayMemo ? (
                      <Text
                        style={[styles.cardMemo, { textAlign: memoTextAlign }]}
                        numberOfLines={isGrid ? 3 : 2}
                      >
                        {displayMemo}
                      </Text>
                    ) : null}
                    <Text style={styles.cardDate}>
                      {new Date(item.createdAt).toLocaleString('ko-KR')}
                    </Text>
                  </View>
                </Pressable>
              );
            }}
          />
        )}
      </View>

      {!selecting ? (
        <View style={styles.bottomBar}>
          {getActiveSkinId() ? (
            <SkinListButtons
              skin={getActiveSkinId()!}
              busy={albumBusy}
              onGallery={handlePickFromLibrary}
              onCapture={onBack}
            />
          ) : (
          <>
          <Pressable
            style={[styles.bottomGalleryButton, albumBusy && styles.bottomButtonDisabled]}
            onPress={handlePickFromLibrary}
            disabled={albumBusy}
            accessibilityLabel="갤러리에서 사진 선택"
          >
            <Image source={galleryButton} style={styles.bottomGalleryButtonImage} resizeMode="contain" />
            {albumBusy ? (
              <View style={styles.bottomGalleryButtonBusy}>
                <ActivityIndicator size="small" color="#fff" />
              </View>
            ) : null}
          </Pressable>
          <Pressable
            style={styles.bottomCapturePillButton}
            onPress={onBack}
            accessibilityLabel="사진 촬영"
          >
            <Image source={captureButton} style={styles.bottomCapturePillButtonImage} resizeMode="contain" />
          </Pressable>
          </>
          )}
        </View>
      ) : selectionCompact ? (
        <View style={styles.exportBottomBar}>
          <View style={styles.pdfBar}>
            <Pressable
              style={styles.pdfBarButton}
              onPress={handleCreatePdf}
              disabled={exportBusy}
            >
              {pdfBusy && !pdfUri ? (
                <ActivityIndicator size="small" color="#2563eb" />
              ) : (
                <Text style={styles.pdfBarButtonText}>PDF 만들기</Text>
              )}
            </Pressable>
            <Pressable
              style={[styles.pdfBarButton, !pdfUri && styles.pdfBarButtonDisabled]}
              onPress={handleSavePdf}
              disabled={!pdfUri || exportBusy}
            >
              <Text
                style={[
                  styles.pdfBarButtonText,
                  !pdfUri && styles.pdfBarButtonTextDisabled,
                ]}
              >
                저장
              </Text>
            </Pressable>
            <Pressable
              style={[styles.pdfBarButton, exportBusy && styles.pdfBarButtonDisabled]}
              onPress={handleSaveImages}
              disabled={exportBusy}
            >
              {imageBusy ? (
                <ActivityIndicator size="small" color="#2563eb" />
              ) : (
                <Text style={styles.pdfBarButtonText}>이미지 저장</Text>
              )}
            </Pressable>
            <Pressable
              style={[styles.pdfBarButtonPrimary, !pdfUri && styles.pdfBarButtonDisabled]}
              onPress={handleSharePdf}
              disabled={!pdfUri || exportBusy}
            >
              <Text
                style={[
                  styles.pdfBarButtonPrimaryText,
                  !pdfUri && styles.pdfBarButtonTextDisabled,
                ]}
              >
                공유
              </Text>
            </Pressable>
          </View>
          <View style={styles.exportBar}>
            <Pressable
              style={[styles.pdfBarButton, exportBusy && styles.pdfBarButtonDisabled]}
              onPress={handleShareProject}
              disabled={exportBusy}
            >
              {projectBusy ? (
                <ActivityIndicator size="small" color="#2563eb" />
              ) : (
                <Text style={styles.pdfBarButtonText}>프로젝트</Text>
              )}
            </Pressable>
            <Pressable
              style={[styles.pdfBarButton, exportBusy && styles.pdfBarButtonDisabled]}
              onPress={handleShareXlsx}
              disabled={exportBusy}
            >
              {xlsxBusy ? (
                <ActivityIndicator size="small" color="#2563eb" />
              ) : (
                <Text style={styles.pdfBarButtonText}>엑셀</Text>
              )}
            </Pressable>
            <Pressable
              style={[styles.pdfBarButton, exportBusy && styles.pdfBarButtonDisabled]}
              onPress={handleShareHwpx}
              disabled={exportBusy}
            >
              {hwpxBusy ? (
                <ActivityIndicator size="small" color="#2563eb" />
              ) : (
                <Text style={styles.pdfBarButtonText}>HWPX</Text>
              )}
            </Pressable>
          </View>
          <Pressable
            style={[styles.joinSendBarButton, exportBusy && styles.pdfBarButtonDisabled]}
            onPress={() => void handleOpenJoinSendPicker()}
            disabled={exportBusy}
          >
            {joinSendBusy ? (
              <ActivityIndicator size="small" color="#2563eb" />
            ) : (
              <Text style={styles.pdfBarButtonText}>사업으로 보내기 ({selectedCount})</Text>
            )}
          </Pressable>
          <Pressable
            style={styles.exportDetailsToggle}
            onPress={openExportNameModal}
            disabled={exportBusy}
          >
            <Text style={styles.exportDetailsToggleText}>파일명·보고서 제목 편집</Text>
            <Text style={styles.exportNameSummary} numberOfLines={1}>
              {pdfFileName || 'VoiceStamp'}
              {pdfReportTitle.trim() ? ` · ${pdfReportTitle.trim()}` : ''}
            </Text>
          </Pressable>
          <Pressable
            style={[styles.joinSendBarButton, exportBusy && styles.pdfBarButtonDisabled]}
            onPress={openBulkTitle}
            disabled={exportBusy || selectedCount === 0}
            accessibilityLabel="선택 항목 제목 바꾸기"
          >
            {bulkTitleBusy ? (
              <ActivityIndicator size="small" color="#2563eb" />
            ) : (
              <Text style={styles.pdfBarButtonText}>제목 바꾸기 ({selectedCount})</Text>
            )}
          </Pressable>
          <Pressable
            style={[styles.deleteButton, exportBusy && styles.pdfBarButtonDisabled]}
            onPress={handleDeleteSelected}
            disabled={exportBusy || deleteBusy}
          >
            {deleteBusy ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Text style={styles.deleteButtonText}>휴지통으로 이동 ({selectedCount})</Text>
            )}
          </Pressable>
        </View>
      ) : null}

      <Modal
        visible={bulkTitleVisible}
        transparent
        animationType="fade"
        onRequestClose={closeBulkTitle}
      >
        <View style={styles.listXlsxPxBg}>
          <View style={styles.listXlsxPxCard}>
            <Text style={styles.joinSendTitle}>제목 바꾸기</Text>
            <Text style={styles.listXlsxPxHint}>
              고른 {selectedCount}장의 저장 제목을 같은 글로 바꿉니다. 최대 80자. 메모·장소·사진은
              그대로입니다.
            </Text>
            <TextInput
              style={styles.listXlsxPxInput}
              value={bulkTitleText}
              onChangeText={setBulkTitleText}
              maxLength={80}
              placeholder="새 제목"
              editable={!bulkTitleBusy}
              accessibilityLabel="바꿀 제목"
            />
            <Pressable
              style={[styles.listXlsxPxPrimary, bulkTitleBusy && styles.pdfBarButtonDisabled]}
              onPress={confirmBulkTitle}
              disabled={bulkTitleBusy}
              accessibilityLabel="제목 저장"
            >
              {bulkTitleBusy ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.listXlsxPxPrimaryText}>저장</Text>
              )}
            </Pressable>
            <Pressable
              style={styles.listXlsxPxSecondary}
              onPress={closeBulkTitle}
              disabled={bulkTitleBusy}
              accessibilityLabel="제목 바꾸기 취소"
            >
              <Text style={styles.listXlsxPxSecondaryText}>취소</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <ExportNameModal
        visible={exportNameModalVisible}
        fileName={draftFileName}
        reportTitle={draftReportTitle}
        onChangeFileName={setDraftFileName}
        onChangeReportTitle={setDraftReportTitle}
        onConfirm={confirmExportNameModal}
        onCancel={cancelExportNameModal}
        disabled={exportBusy}
        cameraHand={cameraHand}
      />

      <StampSaveModal
        visible={editingStamp != null}
        stamp={editingStamp}
        imageUri={editingStamp ? resolveImageUri(editingStamp.imagePath) : null}
        captureStampForExport={captureStampForExport}
        onClose={() => setEditingStamp(null)}
        onSaved={load}
        onTrashed={(id) => removeStampsKeepScroll([id])}
        onRequestFollowUp={(mode) => {
          if (!editingStamp) {
            return;
          }
          void openFollowUpCreate(editingStamp, mode);
        }}
        onRequestCompare={() => {
          if (!editingStamp) {
            return;
          }
          setCompareAnchor(editingStamp);
        }}
      />

      <StampSaveModal
        visible={importModalVisible}
        imageUri={importUri}
        shotAt={importShotAt}
        followUpParent={followUpParent}
        captureStampForExport={captureStampForExport}
        prefetchedLocationSnapshot={importLocationSnapshot}
        locationPrefetchFinished
        allowLiveLocationFallback={followUpParent != null && importLocationSnapshot == null}
        joinSendWay={importJoinSendWay}
        onClose={() => {
          const heldUri = importUri;
          setImportModalVisible(false);
          setImportUri(null);
          setImportShotAt(null);
          setImportLocationSnapshot(null);
          setFollowUpParent(null);
          void discardIncomingAlbumImage(heldUri);
        }}
        onSaved={() => {
          setFollowUpParent(null);
          onChanged();
          load();
        }}
      />

      <FollowLinkCompareSheet
        visible={compareAnchor != null}
        anchor={compareAnchor}
        onClose={() => setCompareAnchor(null)}
        onChanged={() => {
          onChanged();
          load();
        }}
      />
      {xlsxFill && xlsxFill.total >= XLSX_ROW_FILL_MIN ? (
        <View style={styles.xlsxFillOverlay} pointerEvents="none">
          <View style={styles.xlsxFillBox}>
            <Text style={styles.xlsxFillText}>
              {`엑셀 만드는 중 ${xlsxFill.current} / ${xlsxFill.total}`}
            </Text>
            <View style={styles.xlsxFillTrack}>
              <View
                style={[
                  styles.xlsxFillInner,
                  {
                    width: `${Math.max(
                      0,
                      Math.min(100, Math.round((xlsxFill.current / xlsxFill.total) * 100)),
                    )}%`,
                  },
                ]}
              />
            </View>
          </View>
        </View>
      ) : null}
      <Modal
        visible={joinSendPickerVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setJoinSendPickerVisible(false)}
      >
        <Pressable
          style={styles.joinSendBg}
          onPress={() => setJoinSendPickerVisible(false)}
        >
          <Pressable style={styles.joinSendCard} onPress={() => {}}>
            <Text style={styles.joinSendTitle}>참여한 사업</Text>
            <Text style={styles.joinSendHint}>보낼 사업 이름을 누르세요.</Text>
            <ScrollView style={styles.joinSendScroll}>
              {joinSendList.map((item) => {
                const flags = joinHistoryUploadBlocked(item, joinSendOwned);
                const live = joinSendActiveId === item.projectId;
                const sub = [
                  live ? '연결됨' : '',
                  flags.closed ? '종료됨' : '',
                  flags.expired ? '만료됨' : '',
                  item.mark || '',
                ]
                  .filter(Boolean)
                  .join(' · ');
                return (
                  <Pressable
                    key={item.projectId}
                    style={[styles.joinSendRow, flags.blocked && styles.joinSendRowBlocked]}
                    onPress={() => handlePickJoinForSend(item)}
                    disabled={joinSendBusy}
                  >
                    <Text style={styles.joinSendRowTitle}>{item.name}</Text>
                    {sub ? <Text style={styles.joinSendRowSub}>{sub}</Text> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
            <Pressable
              style={styles.joinSendClose}
              onPress={() => setJoinSendPickerVisible(false)}
            >
              <Text style={styles.joinSendCloseText}>닫기</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
      <Modal
        visible={listXlsxPxVisible}
        transparent
        animationType="fade"
        onRequestClose={closeListXlsxPxSheet}
      >
        <View style={styles.listXlsxPxBg}>
          <View style={styles.listXlsxPxCard}>
            <Text style={styles.listXlsxPxTitle}>엑셀 사진 가로 크기 (px)</Text>
            <Text style={styles.listXlsxPxHint}>
              {MIN_INBOX_EXCEL_PREVIEW_WIDTH}–{MAX_INBOX_EXCEL_PREVIEW_WIDTH} · 기본{' '}
              {DEFAULT_INBOX_EXCEL_PREVIEW_WIDTH} · 세로는 비율 유지
            </Text>
            <TextInput
              style={styles.listXlsxPxInput}
              value={listXlsxPxText}
              onChangeText={setListXlsxPxText}
              keyboardType="number-pad"
              maxLength={3}
              placeholder={String(DEFAULT_INBOX_EXCEL_PREVIEW_WIDTH)}
              editable={!xlsxBusy}
            />
            <View style={styles.listXlsxPxChips}>
              {LIST_XLSX_PX_PRESETS.map((n) => (
                <Pressable
                  key={n}
                  style={[
                    styles.listXlsxPxChip,
                    listXlsxPxText === String(n) && styles.listXlsxPxChipOn,
                  ]}
                  onPress={() => setListXlsxPxText(String(n))}
                  disabled={xlsxBusy}
                >
                  <Text
                    style={[
                      styles.listXlsxPxChipText,
                      listXlsxPxText === String(n) && styles.listXlsxPxChipTextOn,
                    ]}
                  >
                    {n}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.listXlsxPxTitle}>글자 크기</Text>
            <Text style={styles.listXlsxPxHint}>작음 10 · 보통 11 · 큼 14 (머리글은 굵게)</Text>
            <View style={styles.listXlsxPxChips}>
              {(
                [
                  { id: 'small' as const, label: '작음' },
                  { id: 'normal' as const, label: '보통' },
                  { id: 'large' as const, label: '큼' },
                ] as const
              ).map((opt) => (
                <Pressable
                  key={opt.id}
                  style={[
                    styles.listXlsxPxChip,
                    listXlsxFontSize === opt.id && styles.listXlsxPxChipOn,
                  ]}
                  onPress={() => setListXlsxFontSize(opt.id)}
                  disabled={xlsxBusy}
                >
                  <Text
                    style={[
                      styles.listXlsxPxChipText,
                      listXlsxFontSize === opt.id && styles.listXlsxPxChipTextOn,
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Pressable
              style={[styles.listXlsxPxPrimary, xlsxBusy && styles.pdfBarButtonDisabled]}
              onPress={confirmListXlsxPxSheet}
              disabled={xlsxBusy}
            >
              <Text style={styles.listXlsxPxPrimaryText}>엑셀 만들기</Text>
            </Pressable>
            <Pressable
              style={styles.listXlsxPxSecondary}
              onPress={closeListXlsxPxSheet}
              disabled={xlsxBusy}
            >
              <Text style={styles.listXlsxPxSecondaryText}>취소</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = skinned(StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f9fafb',
  },
  header: {
    paddingTop: 52,
    paddingHorizontal: 20,
    paddingBottom: 12,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
    gap: 8,
    zIndex: 2,
  },
  headerCompact: {
    paddingBottom: 8,
  },
  headerTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  menuButton: {
    minWidth: 36,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuButtonText: {
    fontSize: 22,
    fontWeight: '700',
    color: '#374151',
    lineHeight: 24,
  },
  menuBackdrop: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1,
  },
  menuCard: {
    position: 'absolute',
    top: 88,
    right: 20,
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    minWidth: 140,
    paddingVertical: 4,
    zIndex: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 6,
  },
  menuItem: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  menuItemText: {
    fontSize: 15,
    color: '#111827',
    fontWeight: '500',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    gap: 8,
  },
  templateChipScroll: {
    marginTop: 10,
    maxHeight: 40,
  },
  templateChipRow: {
    alignItems: 'center',
    gap: 8,
    paddingRight: 4,
  },
  templateChip: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: '#fff',
  },
  templateChipActive: {
    borderColor: '#2563eb',
    backgroundColor: '#eff6ff',
  },
  templateChipText: {
    fontSize: 13,
    color: '#4b5563',
    fontWeight: '500',
  },
  templateChipTextActive: {
    color: '#1d4ed8',
    fontWeight: '700',
  },
  searchMicButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f3f4f6',
  },
  searchMicButtonActive: {
    backgroundColor: '#fee2e2',
  },
  searchMicIcon: {
    width: 22,
    height: 22,
  },
  searchMicDot: {
    color: '#dc2626',
    fontSize: 16,
    fontWeight: '700',
  },
  searchInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 15,
    backgroundColor: '#fff',
    color: '#111',
  },
  searchClearButton: {
    width: 36,
    height: 36,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f3f4f6',
  },
  searchClearText: {
    fontSize: 16,
    color: '#6b7280',
    fontWeight: '600',
  },
  countLine: {
    fontSize: 14,
    color: '#6b7280',
  },
  countNumber: {
    color: '#2563eb',
    fontWeight: '700',
  },
  hintRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  hintIcon: {
    fontSize: 14,
    color: '#9ca3af',
    lineHeight: 18,
  },
  hint: {
    flex: 1,
    fontSize: 13,
    color: '#6b7280',
    lineHeight: 18,
  },
  pdfBar: {
    flexDirection: 'row',
    gap: 8,
  },
  exportBar: {
    flexDirection: 'row',
    gap: 8,
  },
  exportBottomBar: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 28 : 16,
    marginBottom: Platform.OS === 'android' ? 31 : 0,
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
    gap: 8,
  },
  exportDetailsToggle: {
    alignItems: 'center',
    paddingVertical: 4,
    gap: 2,
  },
  exportDetailsToggleText: {
    color: '#2563eb',
    fontWeight: '600',
    fontSize: 14,
  },
  exportNameSummary: {
    color: '#6b7280',
    fontSize: 12,
    maxWidth: '100%',
  },
  pdfBarButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#2563eb',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: '#fff',
  },
  pdfBarButtonPrimary: {
    flex: 1,
    backgroundColor: '#2563eb',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  pdfBarButtonDisabled: {
    opacity: 0.45,
  },
  pdfBarButtonText: {
    color: '#2563eb',
    fontWeight: '600',
    fontSize: 14,
  },
  pdfBarButtonPrimaryText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
  pdfBarButtonTextDisabled: {
    color: '#9ca3af',
  },
  deleteButton: {
    backgroundColor: '#dc2626',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  deleteButtonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#111',
  },
  actionText: {
    color: '#2563eb',
    fontWeight: '600',
    fontSize: 15,
  },
  listArea: {
    flex: 1,
  },
  listAreaWithBottomBar: {
    paddingBottom: 115,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: {
    color: '#6b7280',
    fontSize: 15,
  },
  list: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 16,
  },
  listWithBottomBar: {
    paddingBottom: 131,
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 31,
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 28 : 16,
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
  },
  bottomGalleryButton: {
    flex: 1,
    minHeight: 56,
    borderRadius: 14,
    overflow: 'hidden',
  },
  bottomGalleryButtonImage: {
    width: '100%',
    height: 56,
  },
  bottomGalleryButtonBusy: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  bottomCapturePillButton: {
    flex: 1,
    minHeight: 56,
    borderRadius: 14,
    overflow: 'hidden',
  },
  bottomCapturePillButtonImage: {
    width: '100%',
    height: 56,
  },
  bottomAttachButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 52,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#2563eb',
    backgroundColor: '#fff',
  },
  bottomCaptureButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 52,
    borderRadius: 14,
    backgroundColor: '#2563eb',
  },
  bottomButtonDisabled: {
    opacity: 0.6,
  },
  bottomAttachIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#2563eb',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomAttachIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
  },
  bottomGalleryIcon: {
    width: 36,
    height: 36,
    borderRadius: 8,
  },
  bottomAttachText: {
    color: '#2563eb',
    fontWeight: '700',
    fontSize: 16,
  },
  bottomCaptureIcon: {
    fontSize: 18,
  },
  bottomCaptureText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 16,
  },
  columnWrapper: {
    gap: 10,
    marginBottom: 10,
  },
  card: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderRadius: 0,
    overflow: 'hidden',
    borderWidth: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#f3f4f6',
    marginBottom: 0,
    alignItems: 'stretch',
  },
  cardGrid: {
    flex: 1,
    flexDirection: 'column',
    alignItems: 'stretch',
    marginBottom: 0,
    borderBottomWidth: 0,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#e5e7eb',
    borderRadius: 12,
  },
  /** Fixed left inset while selecting so Image width does not jump on toggle. */
  cardSelectChrome: {
    borderLeftWidth: 3,
    borderLeftColor: 'transparent',
  },
  cardSelected: {
    backgroundColor: '#eff6ff',
    borderLeftColor: '#2563eb',
  },
  checkboxCol: {
    width: 36,
    paddingLeft: 8,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  checkbox: {
    paddingLeft: 8,
    justifyContent: 'center',
  },
  checkboxGrid: {
    width: 38,
    padding: 8,
    alignSelf: 'flex-start',
  },
  checkboxInner: {
    width: 22,
    height: 22,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: '#9ca3af',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    borderColor: '#2563eb',
    backgroundColor: '#2563eb',
  },
  checkmark: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
  thumbnail: {
    width: 76,
    height: 76,
    marginVertical: 4,
    marginLeft: 8,
    marginRight: 10,
    borderRadius: 8,
    backgroundColor: '#e5e7eb',
  },
  thumbnailGrid: {
    width: '100%',
    height: 140,
    margin: 0,
    borderRadius: 0,
    backgroundColor: '#e5e7eb',
  },
  meta: {
    flex: 1,
    paddingVertical: 6,
    paddingRight: 12,
    paddingLeft: 0,
    gap: 3,
    justifyContent: 'center',
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111',
  },
  cardTypeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  collectBadgeOk: {
    fontSize: 11,
    fontWeight: '700',
    color: '#065f46',
    backgroundColor: '#d1fae5',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
  },
  collectBadgeFail: {
    fontSize: 11,
    fontWeight: '700',
    color: '#991b1b',
    backgroundColor: '#fee2e2',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
  },
  collectBadgeRecv: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1e40af',
    backgroundColor: '#dbeafe',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
  },
  cardTypeLabel: {
    fontSize: 12,
    color: '#6b7280',
    lineHeight: 16,
  },
  cardPlace: {
    fontSize: 13,
    color: '#4b5563',
    lineHeight: 18,
  },
  cardMemo: {
    fontSize: 14,
    color: '#6b7280',
    lineHeight: 20,
  },
  cardDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  cardDateIcon: {
    fontSize: 12,
  },
  cardDate: {
    fontSize: 12,
    color: '#9ca3af',
  },
  xlsxFillOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(255,255,255,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: Platform.OS === 'android' ? 72 : 24,
  },
  xlsxFillBox: {
    maxWidth: '84%',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
  },
  xlsxFillText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111',
    textAlign: 'center',
  },
  xlsxFillTrack: {
    marginTop: 8,
    width: 220,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#e5e7eb',
    overflow: 'hidden',
  },
  xlsxFillInner: {
    height: 8,
    borderRadius: 4,
    backgroundColor: '#2563eb',
  },
  joinSendBarButton: {
    borderWidth: 1,
    borderColor: '#2563eb',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: '#fff',
  },
  joinSendBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 24,
  },
  joinSendCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    maxHeight: '70%',
    gap: 8,
  },
  joinSendTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111',
  },
  joinSendHint: {
    fontSize: 12,
    color: '#6b7280',
  },
  joinSendScroll: {
    maxHeight: 320,
  },
  joinSendRow: {
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#e5e7eb',
  },
  joinSendRowBlocked: {
    opacity: 0.45,
  },
  joinSendRowTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111',
  },
  joinSendRowSub: {
    marginTop: 2,
    fontSize: 13,
    color: '#6b7280',
  },
  joinSendClose: {
    paddingVertical: 10,
    alignItems: 'center',
  },
  joinSendCloseText: {
    color: '#2563eb',
    fontWeight: '600',
    fontSize: 15,
  },
  listXlsxPxBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 24,
  },
  listXlsxPxCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    gap: 12,
  },
  listXlsxPxTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
    marginTop: 4,
  },
  listXlsxPxHint: {
    fontSize: 12,
    color: '#6b7280',
    lineHeight: 18,
  },
  listXlsxPxInput: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: '#111',
  },
  listXlsxPxChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  listXlsxPxChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#d1d5db',
    backgroundColor: '#fff',
  },
  listXlsxPxChipOn: {
    backgroundColor: '#111',
    borderColor: '#111',
  },
  listXlsxPxChipText: {
    color: '#111',
    fontWeight: '600',
  },
  listXlsxPxChipTextOn: {
    color: '#fff',
  },
  listXlsxPxPrimary: {
    backgroundColor: '#111',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  listXlsxPxPrimaryText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 16,
  },
  listXlsxPxSecondary: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  listXlsxPxSecondaryText: {
    color: '#111',
    fontWeight: '600',
    fontSize: 15,
  },
}));
