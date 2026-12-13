// node --test scripts/test-skin.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { setActiveSkin, skinned, skinStyle, SKINS } from '../src/services/skin.ts';

const k = SKINS.postmark;

test('밝은 바탕, 카드, 글자, 버튼을 스킨 색으로 바꾼다', () => {
  assert.equal(skinStyle({ backgroundColor: '#fff' }, k).backgroundColor, k.card);
  assert.equal(skinStyle({ backgroundColor: '#f8fafc' }, k).backgroundColor, k.bg);
  assert.equal(skinStyle({ backgroundColor: '#e2e8f0' }, k).backgroundColor, k.chip);
  assert.equal(skinStyle({ backgroundColor: '#2563eb' }, k).backgroundColor, k.accent);
  assert.equal(skinStyle({ backgroundColor: '#0f172a' }, k).backgroundColor, k.dark);
  assert.equal(skinStyle({ color: '#111' }, k).color, k.ink);
  assert.equal(skinStyle({ color: '#64748b' }, k).color, k.sub);
  assert.equal(skinStyle({ color: '#2563eb' }, k).color, k.accent);
  assert.equal(skinStyle({ borderColor: '#cbd5e1' }, k).borderColor, k.line);
});

test('흰 글자, 검정 사진 바탕, 투명 배경, 경고 색은 그대로 둔다', () => {
  assert.equal(skinStyle({ color: '#fff' }, k).color, '#fff');
  assert.equal(skinStyle({ backgroundColor: '#000' }, k).backgroundColor, '#000');
  assert.equal(skinStyle({ backgroundColor: 'rgba(0,0,0,0.5)' }, k).backgroundColor, 'rgba(0,0,0,0.5)');
  assert.equal(skinStyle({ color: '#b91c1c' }, k).color, '#b91c1c');
  assert.equal(skinStyle({ backgroundColor: '#dc2626' }, k).backgroundColor, '#dc2626');
});

test('동그라미는 그대로, 모서리는 스킨에 맞춘다', () => {
  assert.equal(skinStyle({ width: 40, height: 40, borderRadius: 20 }, k).borderRadius, 20);
  assert.equal(skinStyle({ borderRadius: 12 }, k).borderRadius, 3);
});

test('스킨이 없으면 원래 스타일, 있으면 바뀐 스타일', () => {
  const styles = skinned({ card: { backgroundColor: '#fff' } });
  setActiveSkin('mainint');
  assert.equal(styles.card.backgroundColor, '#fff');
  setActiveSkin('trail');
  assert.equal(styles.card.backgroundColor, SKINS.trail.card);
  setActiveSkin('mainint');
  assert.equal(styles.card.backgroundColor, '#fff');
});
