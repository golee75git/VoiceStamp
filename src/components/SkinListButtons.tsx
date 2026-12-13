import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import type { SkinId } from '../services/skin';

type Props = {
  skin: SkinId;
  busy: boolean;
  onGallery: () => void;
  onCapture: () => void;
};

/** Height of the tallest pair, so the list can leave room for it. */
export const SKIN_LIST_BUTTONS_HEIGHT = 100;

const around = (count: number) => Array.from({ length: count }, (_, i) => i);
const turn = (deg: number, radius: number) => [{ rotate: `${deg}deg` }, { translateY: -radius }];

function Gallery({ busy, onPress, style, children }: { busy: boolean; onPress: () => void; style: object; children: React.ReactNode }) {
  return (
    <Pressable
      style={({ pressed }) => [style, (busy || pressed) && styles.dim]}
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel="갤러리에서 사진 선택"
    >
      {children}
      {busy ? <ActivityIndicator size="small" color="#64748b" style={styles.busy} /> : null}
    </Pressable>
  );
}

function Shoot({ onPress, style, children }: { onPress: () => void; style: object; children: React.ReactNode }) {
  return (
    <Pressable
      style={({ pressed }) => [style, pressed && styles.dim]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="사진 촬영"
    >
      {children}
    </Pressable>
  );
}

/** A postage stamp and a red postmark seal. */
function Postmark({ busy, onGallery, onCapture }: Omit<Props, 'skin'>) {
  return (
    <View style={styles.row}>
      <Gallery busy={busy} onPress={onGallery} style={styles.stamp}>
        <View style={styles.stampFace}>
          <View style={styles.frames}>
            <View style={[styles.frame, { left: 8, top: 0 }]} />
            <View style={[styles.frame, { left: 0, top: 8, backgroundColor: '#17264A' }]}>
              <View style={styles.sunDot} />
            </View>
          </View>
          <Text style={styles.stampText}>갤러리</Text>
        </View>
        {(['top', 'bottom'] as const).map((edge) => (
          <View key={edge} style={[styles.holes, { [edge]: -4 }]} pointerEvents="none">
            {around(12).map((i) => (
              <View key={i} style={styles.hole} />
            ))}
          </View>
        ))}
      </Gallery>
      <Shoot onPress={onCapture} style={styles.seal}>
        {around(24).map((i) => (
          <View key={i} style={[styles.sealTick, { transform: turn(i * 15, 39) }]} />
        ))}
        <View style={styles.sealCore}>
          <Text style={styles.sealText}>촬영</Text>
        </View>
      </Shoot>
    </View>
  );
}

/** Two fanned photos and a ring of sound. */
function Ripple({ busy, onGallery, onCapture }: Omit<Props, 'skin'>) {
  return (
    <View style={styles.row}>
      <Gallery busy={busy} onPress={onGallery} style={styles.drop}>
        <View style={styles.fan}>
          <View style={[styles.photo, { left: 2, transform: [{ rotate: '-14deg' }] }]} />
          <View style={[styles.photo, { left: 16, backgroundColor: '#F5FBFA', transform: [{ rotate: '10deg' }] }]} />
        </View>
        <Text style={styles.dropText}>갤러리</Text>
      </Gallery>
      <Shoot onPress={onCapture} style={styles.ringWrap}>
        <View style={styles.ring}>
          {around(24).map((i) => (
            <View key={i} style={[styles.ray, { height: 6 + (i % 3) * 3, transform: turn(i * 15, 37) }]} />
          ))}
          <View style={styles.ringCore}>
            <View style={styles.ringEye} />
          </View>
        </View>
        <Text style={styles.ringText}>촬영</Text>
      </Shoot>
    </View>
  );
}

/** A file folder and a shutter framed in safety stripes. */
function FieldLog({ busy, onGallery, onCapture }: Omit<Props, 'skin'>) {
  return (
    <View style={[styles.row, styles.rowBottom]}>
      <Gallery busy={busy} onPress={onGallery} style={styles.folderWrap}>
        <View style={styles.folderTab} />
        <View style={styles.folder}>
          {['#BFD8C9', '#D9D2C5', '#C7D7EC'].map((color) => (
            <View key={color} style={[styles.folderPhoto, { backgroundColor: color }]} />
          ))}
        </View>
        <Text style={styles.folderText}>갤러리</Text>
      </Gallery>
      <Shoot onPress={onCapture} style={styles.hazard}>
        <View style={styles.stripes} pointerEvents="none">
          {around(22).map((i) => (
            <View key={i} style={styles.stripe} />
          ))}
        </View>
        <View style={styles.hazardCore}>
          <View style={styles.aperture}>
            {around(6).map((i) => (
              <View key={i} style={[styles.blade, { opacity: 0.45 + i * 0.11, transform: turn(i * 60, 11) }]} />
            ))}
          </View>
          <Text style={styles.hazardText}>촬영</Text>
        </View>
      </Shoot>
    </View>
  );
}

/** A film reel key and an orange dial. */
function Radio({ busy, onGallery, onCapture }: Omit<Props, 'skin'>) {
  return (
    <View style={styles.row}>
      <Gallery busy={busy} onPress={onGallery} style={styles.keycap}>
        <View style={styles.reel}>
          {around(5).map((i) => (
            <View key={i} style={[styles.reelHole, { transform: turn(i * 72, 11) }]} />
          ))}
          <View style={styles.reelPin} />
        </View>
        <Text style={styles.keyText}>갤러리</Text>
      </Gallery>
      <Shoot onPress={onCapture} style={styles.dialWrap}>
        {around(12).map((i) => (
          <View key={i} style={[styles.dialDot, { transform: turn(i * 30, 45) }]} />
        ))}
        <View style={styles.dial}>
          <View style={styles.dialRing}>
            <Text style={styles.dialText}>촬영</Text>
          </View>
        </View>
      </Shoot>
    </View>
  );
}

/** Four linked dots, joined to the 「now」 bar. */
function Trail({ busy, onGallery, onCapture }: Omit<Props, 'skin'>) {
  return (
    <View style={[styles.row, { gap: 0 }]}>
      <Gallery busy={busy} onPress={onGallery} style={styles.bubble}>
        <View style={styles.grid}>
          {['#5B2A86', '#8E5BBF', '#B9A3D6', '#5B2A86'].map((color, i) => (
            <View key={i} style={[styles.gridDot, { backgroundColor: color }]} />
          ))}
        </View>
        <Text style={styles.bubbleText}>갤러리</Text>
      </Gallery>
      <View style={styles.link} />
      <Shoot onPress={onCapture} style={styles.nowBar}>
        <View style={styles.nowRing}>
          <View style={styles.nowDot} />
        </View>
        <View>
          <Text style={styles.nowText}>지금 촬영</Text>
          <Text style={styles.nowSub}>기록을 이어 갑니다</Text>
        </View>
      </Shoot>
    </View>
  );
}

const PAIRS = { postmark: Postmark, ripple: Ripple, fieldlog: FieldLog, radio: Radio, trail: Trail };

export function SkinListButtons({ skin, ...rest }: Props) {
  const Pair = PAIRS[skin];
  return (
    <View style={styles.fill}>
      <Pair {...rest} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, height: SKIN_LIST_BUTTONS_HEIGHT },
  rowBottom: { alignItems: 'flex-end' },
  dim: { opacity: 0.7 },
  busy: { position: 'absolute', right: 10, top: 8 },

  stamp: { flex: 1, padding: 7, backgroundColor: '#D5DEEE' },
  stampFace: { height: 66, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: '#17264A' },
  frames: { width: 44, height: 38 },
  frame: { position: 'absolute', width: 34, height: 27, borderWidth: 2, borderColor: '#fff' },
  sunDot: { position: 'absolute', right: 5, top: 4, width: 7, height: 7, borderRadius: 4, backgroundColor: '#fff' },
  stampText: { color: '#fff', fontSize: 17, fontWeight: '700' },
  holes: { position: 'absolute', left: 2, right: 2, flexDirection: 'row', justifyContent: 'space-between' },
  hole: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#FFFFFF' },
  seal: { width: 92, height: 92, borderRadius: 46, borderWidth: 3, borderColor: '#B92B23', alignItems: 'center', justifyContent: 'center', backgroundColor: '#EAEFF6' },
  sealTick: { position: 'absolute', width: 2, height: 6, backgroundColor: '#B92B23' },
  sealCore: { width: 66, height: 66, borderRadius: 33, backgroundColor: '#B92B23', alignItems: 'center', justifyContent: 'center' },
  sealText: { color: '#fff', fontSize: 19, fontWeight: '800' },

  drop: { flex: 1, height: 72, borderTopLeftRadius: 36, borderTopRightRadius: 14, borderBottomLeftRadius: 36, borderBottomRightRadius: 36, borderWidth: 2, borderColor: '#86B0B0', backgroundColor: '#F5FBFA', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
  fan: { width: 44, height: 34 },
  photo: { position: 'absolute', top: 3, width: 24, height: 27, borderRadius: 5, borderWidth: 2.2, borderColor: '#0E2A33' },
  dropText: { color: '#0E2A33', fontSize: 17, fontWeight: '800' },
  ringWrap: { width: 92, alignItems: 'center' },
  ring: { width: 84, height: 84, alignItems: 'center', justifyContent: 'center' },
  ray: { position: 'absolute', width: 4, borderRadius: 2, backgroundColor: '#8F5400' },
  ringCore: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#0E2A33', alignItems: 'center', justifyContent: 'center' },
  ringEye: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#FFB547' },
  ringText: { color: '#0E2A33', fontSize: 13, fontWeight: '800' },

  folderWrap: { flex: 1, alignItems: 'center' },
  folderTab: { alignSelf: 'center', width: 46, height: 10, marginRight: 60, borderTopLeftRadius: 6, borderTopRightRadius: 6, borderWidth: 2, borderBottomWidth: 0, borderColor: '#1D2420', backgroundColor: '#fff' },
  folder: { width: 110, height: 56, borderRadius: 7, borderWidth: 3, borderColor: '#1D2420', backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  folderPhoto: { width: 24, height: 22 },
  folderText: { marginTop: 4, color: '#1D2420', fontSize: 14, fontWeight: '800' },
  hazard: { flex: 1.4, height: 96, padding: 6, borderRadius: 18, overflow: 'hidden', backgroundColor: '#FFC400' },
  stripes: { position: 'absolute', top: -40, bottom: -40, left: -40, right: -40, flexDirection: 'row', justifyContent: 'space-between' },
  stripe: { width: 8, height: '100%', backgroundColor: '#1D2420', transform: [{ rotate: '35deg' }] },
  hazardCore: { flex: 1, borderRadius: 13, backgroundColor: '#1D2420', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
  aperture: { width: 40, height: 40, borderRadius: 20, borderWidth: 3, borderColor: '#FFC400', alignItems: 'center', justifyContent: 'center' },
  blade: { position: 'absolute', width: 7, height: 13, borderRadius: 3, backgroundColor: '#FFC400' },
  hazardText: { color: '#fff', fontSize: 20, fontWeight: '800' },

  keycap: { flex: 1, height: 80, borderRadius: 16, backgroundColor: '#F9FAFF', borderBottomWidth: 7, borderBottomColor: '#10246E', borderWidth: 1, borderColor: '#C3CEF5', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
  reel: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#14213D', alignItems: 'center', justifyContent: 'center' },
  reelHole: { position: 'absolute', width: 9, height: 9, borderRadius: 5, backgroundColor: '#F9FAFF' },
  reelPin: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#FF7A1A' },
  keyText: { color: '#14213D', fontSize: 18, fontWeight: '800' },
  dialWrap: { width: 98, height: 98, alignItems: 'center', justifyContent: 'center' },
  dialDot: { position: 'absolute', width: 5, height: 5, borderRadius: 3, backgroundColor: '#10246E' },
  dial: { width: 74, height: 74, borderRadius: 37, backgroundColor: '#FF7A1A', borderBottomWidth: 5, borderBottomColor: '#A84700', alignItems: 'center', justifyContent: 'center' },
  dialRing: { width: 52, height: 52, borderRadius: 26, borderWidth: 3, borderColor: '#1B1204', alignItems: 'center', justifyContent: 'center' },
  dialText: { color: '#1B1204', fontSize: 16, fontWeight: '800' },

  bubble: { width: 90, height: 84, borderTopLeftRadius: 28, borderTopRightRadius: 28, borderBottomRightRadius: 28, borderBottomLeftRadius: 6, backgroundColor: '#fff', borderWidth: 1, borderColor: '#D8CBEC', alignItems: 'center', justifyContent: 'center', gap: 6 },
  grid: { width: 34, height: 34, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignContent: 'space-between' },
  gridDot: { width: 13, height: 13, borderRadius: 7 },
  bubbleText: { color: '#2B1B3D', fontSize: 13, fontWeight: '800' },
  link: { width: 16, height: 4, backgroundColor: '#5B2A86' },
  nowBar: { flex: 1, height: 74, borderRadius: 37, backgroundColor: '#2B1B3D', flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 14 },
  nowRing: { width: 46, height: 46, borderRadius: 23, borderWidth: 3, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  nowDot: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#FF4F7B' },
  nowText: { color: '#fff', fontSize: 18, fontWeight: '800' },
  nowSub: { color: '#D9C9F0', fontSize: 12 },
});
