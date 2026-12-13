import { useEffect, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';

import {
  extractStampGroupFromImagePath,
  formatStampGroupName,
  resolveImageUri,
} from '../services/fileService';
import { getCurrentSiteName, setCurrentSiteName, type ThemeHomeBg } from '../services/settingsService';
import { listStamps } from '../services/stampRepository';
import type { Stamp } from '../types/stamp';

type Props = {
  theme: ThemeHomeBg;
  refreshKey: number;
  disabled: boolean;
  busyText: string | null;
  notice: string | null;
  joinName: string | null;
  onCapture: () => void;
  /** Absent where voice capture is not supported. */
  onVoice?: () => void;
  onCollect?: () => void;
  onTemplate: () => void;
  onList: () => void;
  onSettings: () => void;
};

type HomeData = { site: string; today: Stamp[] };

const siteOf = (group: string) => group.replace(/^\d{8}(_|$)/, '');
const pad = (value: number) => String(value).padStart(2, '0');

function useHomeData(refreshKey: number): HomeData {
  const [data, setData] = useState<HomeData>({ site: '', today: [] });
  useEffect(() => {
    let cancelled = false;
    void Promise.all([getCurrentSiteName(), listStamps()])
      .then(([site, stamps]) => {
        const start = new Date();
        start.setHours(0, 0, 0, 0);
        const today = stamps.filter((stamp) => stamp.createdAt >= start.getTime());
        if (!cancelled) setData({ site: siteOf(site), today });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);
  return data;
}

/* Small line icons drawn with views, so no new image or library is needed. */
type IconKind = 'list' | 'template' | 'collect' | 'settings' | 'mic' | 'camera';

function Icon({ kind, color, size = 26 }: { kind: IconKind; color: string; size?: number }) {
  const u = size / 24;
  const box = (x: number, y: number, w: number, h: number, radius = 2, filled = false, key?: string) => (
    <View
      key={key}
      style={{
        position: 'absolute',
        left: x * u,
        top: y * u,
        width: w * u,
        height: h * u,
        borderRadius: radius * u,
        borderWidth: filled ? 0 : Math.max(1.5, 1.8 * u),
        borderColor: color,
        backgroundColor: filled ? color : 'transparent',
      }}
    />
  );
  const parts: Record<IconKind, ReactNode[]> = {
    list: [box(3, 4, 18, 16, 3, false, 'a'), box(7, 9, 10, 2, 1, true, 'b'), box(7, 14, 10, 2, 1, true, 'c')],
    template: [box(5, 2, 14, 20, 3, false, 'a'), box(9, 8, 6, 2, 1, true, 'b'), box(9, 13, 6, 2, 1, true, 'c')],
    collect: [box(9, 2, 6, 6, 3, false, 'a'), box(2, 15, 6, 6, 3, false, 'b'), box(16, 15, 6, 6, 3, false, 'c'), box(11, 8, 2, 7, 1, true, 'd'), box(8, 17, 8, 2, 1, true, 'e')],
    settings: [box(3, 6, 18, 2, 1, true, 'a'), box(13, 3, 7, 8, 4, true, 'b'), box(3, 16, 18, 2, 1, true, 'c'), box(5, 13, 7, 8, 4, true, 'd')],
    mic: [box(9, 2, 6, 12, 3, true, 'a'), box(5, 9, 14, 9, 7, false, 'b'), box(11, 18, 2, 4, 1, true, 'c')],
    camera: [box(2, 7, 20, 13, 3, false, 'a'), box(8, 4, 8, 4, 1, true, 'b'), box(8.5, 10, 7, 7, 4, false, 'c')],
  };
  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden>
      {parts[kind]}
    </View>
  );
}

function menuItems(props: Props) {
  return [
    props.onCollect ? { kind: 'collect' as const, label: '모으기', onPress: props.onCollect } : null,
    { kind: 'template' as const, label: '템플릿', onPress: props.onTemplate },
    { kind: 'list' as const, label: '목록', onPress: props.onList },
    { kind: 'settings' as const, label: '설정', onPress: props.onSettings },
  ].filter((item) => item !== null);
}

function Menu({ props, icon, text }: { props: Props; icon: string; text: string }) {
  return (
    <View style={styles.menu}>
      {menuItems(props).map((item) => (
        <Pressable
          key={item.label}
          style={styles.menuItem}
          onPress={item.onPress}
          disabled={props.disabled}
          accessibilityRole="button"
          accessibilityLabel={item.label}
        >
          <Icon kind={item.kind} color={icon} />
          <Text style={[styles.menuText, { color: text }]}>{item.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Save/upload notice and the joined project, shown by every theme. */
function Banners({ props }: { props: Props }) {
  return (
    <>
      {props.notice ? (
        <Text style={styles.notice} numberOfLines={1} accessibilityLiveRegion="polite">
          {props.notice}
        </Text>
      ) : null}
      {props.joinName ? (
        <Pressable
          style={styles.join}
          onPress={props.onCollect}
          disabled={props.disabled || !props.onCollect}
          accessibilityRole="button"
          accessibilityLabel={`이 사업으로 전송, ${props.joinName}`}
        >
          <Text style={styles.joinText} numberOfLines={1}>
            이 사업으로 전송: {props.joinName}
          </Text>
        </Pressable>
      ) : null}
    </>
  );
}

const PERFORATION = [0, 1, 2, 3, 4, 5];

function Postmark({ props, data, scale }: { props: Props; data: HomeData; scale: number }) {
  const ink = '#17264A';
  const paper = '#EAEFF6';
  const size = 288 * scale;
  const center = size / 2;
  const now = new Date();
  const phrase = `${data.site || '미분류'} · 오늘 ${data.today.length}장 · ${now.getFullYear()}.${pad(now.getMonth() + 1)}.${pad(now.getDate())} · `;
  const letters = Array.from(phrase.repeat(Math.ceil(36 / phrase.length))).slice(0, 36);
  return (
    <>
      <Text style={[styles.postTitle, { color: ink }]}>보이스스탬프</Text>
      <Text style={[styles.postSub, { color: ink }]}>말하면 찍히고, 현장에 남습니다.</Text>
      <Banners props={props} />
      <View style={styles.hero}>
        <Pressable
          style={{ width: size, height: size }}
          onPress={props.onCapture}
          disabled={props.disabled}
          accessibilityRole="button"
          accessibilityLabel="사진 촬영"
        >
          {Array.from({ length: 60 }, (_, i) => (
            <View
              key={`t${i}`}
              style={{
                position: 'absolute',
                left: center - 1,
                top: center - 4,
                width: 2,
                height: 8,
                backgroundColor: ink,
                transform: [{ rotate: `${i * 6}deg` }, { translateY: -(center - 4) }],
              }}
            />
          ))}
          <View style={[styles.ring, { left: 12, top: 12, right: 12, bottom: 12, borderWidth: 3, borderColor: ink, borderRadius: center }]} />
          <View style={[styles.ring, { left: 44 * scale, top: 44 * scale, right: 44 * scale, bottom: 44 * scale, borderWidth: 1.5, borderColor: ink, borderRadius: center }]} />
          {letters.map((letter, i) => (
            <Text
              key={`c${i}`}
              style={{
                position: 'absolute',
                left: center - 8,
                top: center - 9,
                width: 16,
                textAlign: 'center',
                fontSize: 13,
                color: ink,
                transform: [{ rotate: `${i * 10}deg` }, { translateY: -(center - 29 * scale) }],
              }}
            >
              {letter}
            </Text>
          ))}
          <View style={[styles.core, { left: 62 * scale, top: 62 * scale, right: 62 * scale, bottom: 62 * scale, borderRadius: center, backgroundColor: ink }]}>
            <Text style={styles.coreText}>촬영</Text>
          </View>
        </Pressable>
      </View>
      {props.onVoice ? (
        <Pressable style={styles.sealButton} onPress={props.onVoice} disabled={props.disabled} accessibilityRole="button">
          <Icon kind="mic" color="#fff" />
          <Text style={styles.sealText}>말해서 찍기</Text>
        </Pressable>
      ) : null}
      <View style={styles.stampRow}>
        {menuItems(props).map((item) => (
          <Pressable
            key={item.label}
            style={styles.stamp}
            onPress={item.onPress}
            disabled={props.disabled}
            accessibilityRole="button"
            accessibilityLabel={item.label}
          >
            <View style={[styles.stampFace, { backgroundColor: ink }]}>
              <Icon kind={item.kind} color="#fff" size={24} />
              <Text style={styles.stampText}>{item.label}</Text>
            </View>
            {(['top', 'bottom'] as const).map((edge) => (
              <View key={edge} style={[styles.holesAcross, { [edge]: -4 }]} pointerEvents="none">
                {PERFORATION.map((i) => (
                  <View key={i} style={[styles.hole, { backgroundColor: paper }]} />
                ))}
              </View>
            ))}
            {(['left', 'right'] as const).map((edge) => (
              <View key={edge} style={[styles.holesDown, { [edge]: -4 }]} pointerEvents="none">
                {PERFORATION.map((i) => (
                  <View key={i} style={[styles.hole, { backgroundColor: paper }]} />
                ))}
              </View>
            ))}
          </Pressable>
        ))}
      </View>
    </>
  );
}

const BARS = Array.from({ length: 72 }, (_, i) => Math.abs(Math.sin(i * 0.44)) * 0.6 + Math.abs(Math.sin(i * 0.15 + 1.3)) * 0.4);

function Ripple({ props, data, scale }: { props: Props; data: HomeData; scale: number }) {
  const size = 286 * scale;
  const center = size / 2;
  const core = 156 * scale;
  return (
    <>
      <View style={styles.rowBetween}>
        <Text style={styles.ripBrand}>VoiceStamp</Text>
        <View style={styles.ripChip}>
          <Text style={styles.ripChipText} numberOfLines={1}>
            {data.site || '미분류'}, {data.today.length}장
          </Text>
        </View>
      </View>
      <Text style={styles.ripTitle}>“찍어” 하고{'\n'}말해 보세요</Text>
      <Text style={styles.ripSlogan}>찍고 말하면 기록 끝</Text>
      <Banners props={props} />
      <View style={styles.hero}>
        <Pressable
          style={{ width: size, height: size }}
          onPress={props.onVoice ?? props.onCapture}
          disabled={props.disabled}
          accessibilityRole="button"
          accessibilityLabel={props.onVoice ? '음성 촬영 시작' : '사진 촬영'}
        >
          {BARS.map((amp, i) => {
            const length = (10 + 38 * amp) * scale;
            const inner = 90 * scale;
            return (
              <View
                key={i}
                style={{
                  position: 'absolute',
                  left: center - 2,
                  top: center - length / 2,
                  width: 4,
                  height: length,
                  borderRadius: 2,
                  backgroundColor: '#FFB547',
                  opacity: 0.4 + 0.6 * amp,
                  transform: [{ rotate: `${i * 5}deg` }, { translateY: -(inner + length / 2) }],
                }}
              />
            );
          })}
          <View style={[styles.core, { left: center - core / 2, top: center - core / 2, width: core, height: core, borderRadius: core / 2, backgroundColor: '#FFB547' }]}>
            <Icon kind={props.onVoice ? 'mic' : 'camera'} color="#0E2A33" size={72 * scale} />
          </View>
        </Pressable>
      </View>
      {props.onVoice ? (
        <View style={styles.chips}>
          {['한 장 더', '메모에 …', '저장', '현장 시작'].map((word) => (
            <Text key={word} style={styles.chip}>
              {word}
            </Text>
          ))}
        </View>
      ) : null}
      <Pressable style={styles.handButton} onPress={props.onCapture} disabled={props.disabled} accessibilityRole="button">
        <Icon kind="camera" color="#0E2A33" />
        <Text style={styles.handText}>손으로 촬영</Text>
      </Pressable>
      <Menu props={props} icon="#FFB547" text="#D8E6E4" />
    </>
  );
}

function Trail({ props, data }: { props: Props; data: HomeData }) {
  const recent = data.today.slice(0, 3).reverse();
  const places = new Set(data.today.map((stamp) => siteOf(extractStampGroupFromImagePath(stamp.imagePath) ?? '') || '미분류'));
  const now = new Date();
  return (
    <>
      <Text style={styles.trailTitle}>
        {now.getMonth() + 1}월 {now.getDate()}일,{'\n'}
        {data.today.length === 0 ? '첫 기록을 남겨 보세요' : `${places.size}곳에서 ${data.today.length}장`}
      </Text>
      <Banners props={props} />
      <View style={styles.trail}>
        {recent.length > 0 ? <View style={styles.trailLine} pointerEvents="none" /> : null}
        {recent.map((stamp) => {
          const at = new Date(stamp.createdAt);
          return (
            <Pressable
              key={stamp.id}
              style={styles.entry}
              onPress={props.onList}
              disabled={props.disabled}
              accessibilityRole="button"
            >
              <Text style={styles.entryTime}>
                {pad(at.getHours())}:{pad(at.getMinutes())}
              </Text>
              <View style={styles.entryDot} />
              <View style={styles.entryCard}>
                <Image source={{ uri: resolveImageUri(stamp.imagePath) }} style={styles.entryThumb} resizeMethod="resize" />
                <View style={styles.entryWords}>
                  <Text style={styles.entryMemo} numberOfLines={1}>
                    {stamp.memo.trim() || stamp.title}
                  </Text>
                  <Text style={styles.entryPlace} numberOfLines={1}>
                    {siteOf(extractStampGroupFromImagePath(stamp.imagePath) ?? '') || '미분류'}
                  </Text>
                </View>
              </View>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.nowRow}>
        <Text style={styles.nowText}>지금</Text>
        <View style={styles.nowDot} />
        <Pressable
          style={styles.nowShutter}
          onPress={props.onCapture}
          disabled={props.disabled}
          accessibilityRole="button"
          accessibilityLabel="사진 촬영"
        >
          <Icon kind="camera" color="#fff" size={32} />
        </Pressable>
        {props.onVoice ? (
          <Pressable style={styles.nowVoice} onPress={props.onVoice} disabled={props.disabled} accessibilityRole="button">
            <Icon kind="mic" color="#FF8FB1" />
            <Text style={styles.nowVoiceText}>말해서 찍기</Text>
          </Pressable>
        ) : null}
      </View>
      <Menu props={props} icon="#5B2A86" text="#2B1B3D" />
    </>
  );
}

const memoOf = (stamp: Stamp) => stamp.memo.trim() || stamp.title;
const clock = (time: number) => `${pad(new Date(time).getHours())}:${pad(new Date(time).getMinutes())}`;

function FieldLog({ props, data, onSiteChanged }: { props: Props; data: HomeData; onSiteChanged: () => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const now = new Date();

  const saveSite = async (name: string) => {
    const trimmed = name.trim();
    await setCurrentSiteName(trimmed ? formatStampGroupName(Date.now(), trimmed) : '');
    setDraft(null);
    onSiteChanged();
  };

  return (
    <>
      <View style={styles.logHead}>
        <View style={styles.rowBetween}>
          <Text style={styles.logBrand}>VoiceStamp</Text>
          <Pressable style={styles.logChange} onPress={() => setDraft(data.site)} disabled={props.disabled} accessibilityRole="button">
            <Text style={styles.logChangeText}>현장 바꾸기</Text>
          </Pressable>
        </View>
        <Text style={styles.logSite} numberOfLines={2}>
          {data.site || '미분류'}
        </Text>
        <View style={styles.logCountRow}>
          <Text style={styles.logCount}>{data.today.length}</Text>
          <Text style={styles.logCountText}>
            장 찍음, {now.getMonth() + 1}월 {now.getDate()}일
          </Text>
        </View>
      </View>
      <Banners props={props} />
      <Text style={styles.logSection}>방금 기록</Text>
      {data.today.length === 0 ? (
        <Text style={styles.logEmpty}>오늘 기록이 없습니다. 아래 버튼으로 첫 사진을 남겨 보세요.</Text>
      ) : (
        <View style={styles.logThumbs}>
          {[0, 1, 2].map((slot) => {
            const stamp = data.today[slot];
            if (!stamp) return <View key={slot} style={styles.logSlot} />;
            return (
              <Pressable key={stamp.id} style={styles.logCard} onPress={props.onList} disabled={props.disabled} accessibilityRole="button">
                <Image source={{ uri: resolveImageUri(stamp.imagePath) }} style={styles.logImage} resizeMethod="resize" />
                <Text style={styles.logMemo} numberOfLines={1}>
                  {memoOf(stamp)}
                </Text>
                <Text style={styles.logTime}>{clock(stamp.createdAt)}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
      <View style={styles.spacer} />
      <View style={styles.logActions}>
        {props.onVoice ? (
          <Pressable style={[styles.logAction, styles.logVoice]} onPress={props.onVoice} disabled={props.disabled} accessibilityRole="button">
            <Icon kind="mic" color="#fff" size={34} />
            <Text style={styles.logActionText}>음성 촬영</Text>
          </Pressable>
        ) : null}
        <Pressable style={[styles.logAction, styles.logShoot]} onPress={props.onCapture} disabled={props.disabled} accessibilityRole="button">
          <Icon kind="camera" color="#FFC400" size={34} />
          <Text style={styles.logActionText}>촬영</Text>
        </Pressable>
      </View>
      <Menu props={props} icon="#1D2420" text="#1D2420" />

      <Modal visible={draft !== null} transparent animationType="fade" onRequestClose={() => setDraft(null)}>
        <View style={styles.backdrop}>
          <View style={styles.dialog}>
            <Text style={styles.dialogTitle}>현장 바꾸기</Text>
            <TextInput
              style={styles.input}
              value={draft ?? ''}
              onChangeText={setDraft}
              placeholder="예: 강릉초등학교"
              placeholderTextColor="#64748b"
              maxLength={40}
              autoFocus
            />
            <View style={styles.dialogRow}>
              <Pressable style={styles.dialogButton} onPress={() => setDraft(null)}>
                <Text style={styles.dialogButtonText}>취소</Text>
              </Pressable>
              <Pressable style={styles.dialogButton} onPress={() => void saveSite('')}>
                <Text style={styles.dialogButtonText}>현장 없음</Text>
              </Pressable>
              <Pressable style={[styles.dialogButton, styles.dialogPrimary]} onPress={() => void saveSite(draft ?? '')}>
                <Text style={[styles.dialogButtonText, styles.dialogPrimaryText]}>저장</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

function Radio({ props, data }: { props: Props; data: HomeData }) {
  const now = new Date();
  const last = data.today[0];
  return (
    <>
      <View style={styles.rowBetween}>
        <Text style={styles.radioBrand}>보이스스탬프</Text>
        <View style={styles.radioReady}>
          <View style={styles.radioLamp} />
          <Text style={styles.radioReadyText}>준비</Text>
        </View>
      </View>
      <Banners props={props} />
      <View style={styles.lcdFrame}>
        <View style={styles.lcd}>
          <Text style={styles.lcdSmall}>현장</Text>
          <Text style={styles.lcdSite} numberOfLines={2}>
            {data.site || '미분류'}
          </Text>
          <View style={styles.rowBetween}>
            <Text style={styles.lcdText}>
              {now.getMonth() + 1}월 {now.getDate()}일
            </Text>
            <Text style={styles.lcdText}>{data.today.length}장</Text>
          </View>
          <Text style={styles.lcdLast} numberOfLines={1}>
            마지막 기록: {last ? memoOf(last) : '없음'}
          </Text>
        </View>
      </View>
      <View style={styles.grille} accessibilityElementsHidden>
        {Array.from({ length: 36 }, (_, i) => (
          <View key={i} style={styles.grilleHole} />
        ))}
      </View>
      {props.onVoice ? (
        <Pressable
          style={({ pressed }) => [styles.talk, pressed && styles.pressedDown]}
          onPress={props.onVoice}
          disabled={props.disabled}
          accessibilityRole="button"
        >
          <Icon kind="mic" color="#1B1204" size={40} />
          <Text style={styles.talkText}>눌러서 말하기</Text>
        </Pressable>
      ) : null}
      <View style={styles.hero}>
        <Pressable
          style={({ pressed }) => [styles.radioShutter, pressed && styles.pressedDown]}
          onPress={props.onCapture}
          disabled={props.disabled}
          accessibilityRole="button"
          accessibilityLabel="사진 촬영"
        >
          <Icon kind="camera" color="#14213D" size={40} />
        </Pressable>
      </View>
      <View style={styles.keys}>
        {menuItems(props).map((item) => (
          <Pressable
            key={item.label}
            style={({ pressed }) => [styles.key, pressed && styles.pressedDown]}
            onPress={item.onPress}
            disabled={props.disabled}
            accessibilityRole="button"
            accessibilityLabel={item.label}
          >
            <Icon kind={item.kind} color="#14213D" size={24} />
            <Text style={styles.keyText}>{item.label}</Text>
          </Pressable>
        ))}
      </View>
    </>
  );
}

const FILL: Record<ThemeHomeBg, string> = {
  postmark: '#EAEFF6',
  ripple: '#0E2A33',
  fieldlog: '#EEF0EA',
  radio: '#2449C9',
  trail: '#F4EFFB',
};

/** Home layouts chosen in settings. Each keeps the same actions as the classic home. */
export function ThemeHome(props: Props) {
  const [siteVersion, setSiteVersion] = useState(0);
  const data = useHomeData(props.refreshKey * 1000 + siteVersion);
  const { width, height } = useWindowDimensions();
  const scale = Math.max(0.7, Math.min(1, height / 844, width / 390));
  return (
    <View style={[styles.screen, { backgroundColor: FILL[props.theme] }]}>
      <StatusBar style={props.theme === 'ripple' || props.theme === 'radio' ? 'light' : 'dark'} />
      <ScrollView contentContainerStyle={styles.content} bounces={false}>
        {props.theme === 'postmark' ? (
          <Postmark props={props} data={data} scale={scale} />
        ) : props.theme === 'ripple' ? (
          <Ripple props={props} data={data} scale={scale} />
        ) : props.theme === 'fieldlog' ? (
          <FieldLog props={props} data={data} onSiteChanged={() => setSiteVersion((value) => value + 1)} />
        ) : props.theme === 'radio' ? (
          <Radio props={props} data={data} />
        ) : (
          <Trail props={props} data={data} />
        )}
      </ScrollView>
      {props.busyText ? (
        <View style={styles.busy}>
          <ActivityIndicator size="large" color="#fff" />
          <Text style={styles.busyText}>{props.busyText}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1, width: '100%', maxWidth: 430, alignSelf: 'center', paddingHorizontal: 22, paddingTop: 48, paddingBottom: 48 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  hero: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 12 },
  ring: { position: 'absolute' },
  core: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  coreText: { color: '#fff', fontSize: 34, fontWeight: '800' },
  menu: { flexDirection: 'row', marginTop: 16 },
  menuItem: { flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 6 },
  menuText: { fontSize: 13, fontWeight: '600' },
  notice: { alignSelf: 'center', marginTop: 10, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, overflow: 'hidden', backgroundColor: '#0f172a', color: '#f8fafc', fontSize: 14, fontWeight: '700' },
  join: { alignSelf: 'center', marginTop: 8, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 10, backgroundColor: '#065f46' },
  joinText: { color: '#ecfdf5', fontSize: 14, fontWeight: '800' },
  busy: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: 16, backgroundColor: 'rgba(0,0,0,0.55)' },
  busyText: { color: '#e5e7eb', fontSize: 15 },

  postTitle: { fontSize: 36, fontWeight: '800' },
  postSub: { marginTop: 4, fontSize: 15 },
  sealButton: { minHeight: 62, borderRadius: 8, backgroundColor: '#C8342B', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, marginBottom: 22 },
  sealText: { color: '#fff', fontSize: 20, fontWeight: '800' },
  stampRow: { flexDirection: 'row', gap: 12, paddingHorizontal: 4 },
  stamp: { flex: 1, padding: 6, backgroundColor: '#fff' },
  stampFace: { alignItems: 'center', gap: 6, paddingVertical: 12 },
  stampText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  holesAcross: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'space-around' },
  holesDown: { position: 'absolute', top: 0, bottom: 0, justifyContent: 'space-around' },
  hole: { width: 8, height: 8, borderRadius: 4 },

  ripBrand: { color: '#F3F7F6', fontSize: 17, fontWeight: '700' },
  ripChip: { flexShrink: 1, minHeight: 40, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 999, backgroundColor: '#173B45' },
  ripChipText: { color: '#F3F7F6', fontSize: 14 },
  ripTitle: { marginTop: 26, color: '#F3F7F6', fontSize: 40, lineHeight: 50, fontWeight: '800' },
  ripSlogan: { marginTop: 10, color: '#FFB547', fontSize: 22, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginBottom: 16 },
  chip: { color: '#BFD3D1', fontSize: 14, paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: '#3E6068' },
  handButton: { minHeight: 56, borderRadius: 16, backgroundColor: '#F3F7F6', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  handText: { color: '#0E2A33', fontSize: 18, fontWeight: '700' },

  spacer: { flexGrow: 1, minHeight: 16 },
  logHead: { marginHorizontal: -22, marginTop: -48, paddingHorizontal: 22, paddingTop: 48, paddingBottom: 22, gap: 12, backgroundColor: '#FFC400' },
  logBrand: { color: '#1D2420', fontSize: 14, fontWeight: '800' },
  logChange: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 8, backgroundColor: '#1D2420' },
  logChangeText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  logSite: { color: '#1D2420', fontSize: 36, lineHeight: 44, fontWeight: '800' },
  logCountRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  logCount: { color: '#1D2420', fontSize: 68, lineHeight: 74, fontWeight: '800' },
  logCountText: { color: '#1D2420', fontSize: 16, fontWeight: '800' },
  logSection: { marginTop: 20, marginBottom: 10, color: '#1D2420', fontSize: 16, fontWeight: '800' },
  logEmpty: { color: '#56625B', fontSize: 14, lineHeight: 20 },
  logThumbs: { flexDirection: 'row', gap: 10 },
  logSlot: { flex: 1 },
  logCard: { flex: 1, overflow: 'hidden', borderRadius: 10, backgroundColor: '#fff', paddingBottom: 8 },
  logImage: { width: '100%', height: 86, backgroundColor: '#d8dcd2' },
  logMemo: { marginTop: 6, paddingHorizontal: 8, color: '#1D2420', fontSize: 12, fontWeight: '700' },
  logTime: { paddingHorizontal: 8, color: '#56625B', fontSize: 12 },
  logActions: { flexDirection: 'row', gap: 12 },
  logAction: { flex: 1, height: 104, borderRadius: 20, alignItems: 'center', justifyContent: 'center', gap: 8 },
  logVoice: { backgroundColor: '#1F6F50' },
  logShoot: { backgroundColor: '#1D2420' },
  logActionText: { color: '#fff', fontSize: 18, fontWeight: '800' },
  backdrop: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,0.6)' },
  dialog: { padding: 18, gap: 12, borderRadius: 12, backgroundColor: '#fff' },
  dialogTitle: { color: '#0f172a', fontSize: 17, fontWeight: '800' },
  input: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, color: '#0f172a', fontSize: 16 },
  dialogRow: { flexDirection: 'row', gap: 8 },
  dialogButton: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 8, backgroundColor: '#e2e8f0' },
  dialogButtonText: { color: '#0f172a', fontSize: 14, fontWeight: '700' },
  dialogPrimary: { backgroundColor: '#1D2420' },
  dialogPrimaryText: { color: '#fff' },

  radioBrand: { color: '#fff', fontSize: 24, fontWeight: '800' },
  radioReady: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  radioLamp: { width: 14, height: 14, borderRadius: 7, backgroundColor: '#5CFF8D' },
  radioReadyText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  lcdFrame: { marginTop: 18, padding: 12, borderRadius: 22, backgroundColor: '#10246E' },
  lcd: { padding: 16, gap: 8, borderRadius: 12, backgroundColor: '#C7DDBB' },
  lcdSmall: { color: '#13260F', fontSize: 14, fontFamily: 'monospace' },
  lcdSite: { color: '#13260F', fontSize: 28, lineHeight: 36, fontWeight: '800', fontFamily: 'monospace' },
  lcdText: { color: '#13260F', fontSize: 16, fontWeight: '700', fontFamily: 'monospace' },
  lcdLast: { color: '#13260F', fontSize: 14, fontFamily: 'monospace', borderTopWidth: 2, borderTopColor: '#46603D', paddingTop: 8 },
  grille: { alignSelf: 'center', width: 192, flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 16 },
  grilleHole: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#10246E' },
  talk: { height: 106, borderRadius: 26, backgroundColor: '#FF7A1A', borderBottomWidth: 9, borderBottomColor: '#A84700', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16 },
  talkText: { color: '#1B1204', fontSize: 28, fontWeight: '800' },
  radioShutter: { width: 108, height: 108, borderRadius: 54, backgroundColor: '#F4F5F7', borderWidth: 9, borderColor: '#D5D9E2', borderBottomColor: '#10246E', alignItems: 'center', justifyContent: 'center' },
  keys: { flexDirection: 'row', gap: 12 },
  key: { flex: 1, height: 74, borderRadius: 14, backgroundColor: '#F4F5F7', borderBottomWidth: 6, borderBottomColor: '#10246E', alignItems: 'center', justifyContent: 'center', gap: 6 },
  keyText: { color: '#14213D', fontSize: 13, fontWeight: '800' },
  pressedDown: { transform: [{ translateY: 3 }], opacity: 0.9 },

  trailTitle: { color: '#2B1B3D', fontSize: 30, lineHeight: 40, fontWeight: '800' },
  trail: { flexGrow: 1, marginTop: 22, gap: 14 },
  trailLine: { position: 'absolute', left: 61, top: 30, bottom: 0, width: 3, backgroundColor: '#5B2A86' },
  entry: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  entryTime: { width: 44, color: '#2B1B3D', fontSize: 14, fontWeight: '700' },
  entryDot: { width: 17, height: 17, borderRadius: 9, borderWidth: 4, borderColor: '#5B2A86', backgroundColor: '#F4EFFB' },
  entryCard: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 18, backgroundColor: '#fff' },
  entryThumb: { width: 60, height: 60, borderRadius: 14, backgroundColor: '#ddd6ea' },
  entryWords: { flex: 1, gap: 2 },
  entryMemo: { color: '#2B1B3D', fontSize: 16, fontWeight: '700' },
  entryPlace: { color: '#5F5273', fontSize: 13 },
  nowRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14 },
  nowText: { width: 44, color: '#C2185B', fontSize: 15, fontWeight: '800' },
  nowDot: { width: 17, height: 17, borderRadius: 9, backgroundColor: '#E91E63' },
  nowShutter: { width: 80, height: 80, borderRadius: 40, backgroundColor: '#E91E63', alignItems: 'center', justifyContent: 'center' },
  nowVoice: { flex: 1, minHeight: 62, borderRadius: 31, backgroundColor: '#2B1B3D', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  nowVoiceText: { color: '#fff', fontSize: 16, fontWeight: '800' },
});
