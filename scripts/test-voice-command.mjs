// node --test scripts/test-voice-command.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeUtterance,
  parseConfirm,
  parseVoiceCommand,
  stripWakeWord,
} from '../src/services/voiceCommandParser.ts';
import { matchSite, tidySiteName } from '../src/services/voiceSiteMatch.ts';

const parse = (text) => parseVoiceCommand(normalizeUtterance(text));

test('촬영 명령', () => {
  for (const text of ['찍어', '사진 찍어', '사진 찍어줘.', '촬영', '촬영해줘', '한 장 더', '하나 더 찍어']) {
    assert.equal(parse(text).action, 'CAPTURE', text);
  }
});

test('대화 속 단어는 촬영하지 않는다', () => {
  for (const text of ['어제 사진 찍어봤는데', '촬영이 어려운 장소임', '사진', '찍어 놓은 게 있어']) {
    assert.equal(parse(text).action, 'UNKNOWN', text);
  }
});

test('부정과 취소', () => {
  for (const text of ['찍지 마', '촬영하지 마', '취소', '사진 찍지 말고']) {
    assert.equal(parse(text).action, 'CANCEL', text);
  }
});

test('현장 설정', () => {
  const cases = {
    '강릉초등학교 현장 시작': '강릉초등학교',
    '강릉초등학교로 설정해줘': '강릉초등학교',
    '강릉초 현장으로 변경': '강릉초',
    '지금부터 강릉초등학교야': '강릉초등학교',
    '강릉초등학교 무선망 개선공사 시작': '강릉초등학교 무선망 개선공사',
  };
  for (const [text, site] of Object.entries(cases)) {
    assert.deepEqual(parse(text), { action: 'SET_SITE', siteName: site }, text);
  }
});

test('촬영과 현장 동시 지정', () => {
  const cases = {
    '사진 찍고 강릉초등학교 현장으로 저장해줘': '강릉초등학교',
    '강릉초등학교로 사진 찍어줘': '강릉초등학교',
    '사진 찍어서 경포초 현장에 넣어줘': '경포초',
    '강릉초 무선망 공사로 촬영하고 저장해줘': '강릉초 무선망 공사',
    '사진 찍고 강릉초등학교 무선망 공사 현장으로 저장해줘': '강릉초등학교 무선망 공사',
  };
  for (const [text, site] of Object.entries(cases)) {
    assert.deepEqual(parse(text), { action: 'CAPTURE_WITH_SITE', siteName: site }, text);
  }
});

test('설명은 촬영 단어가 있어도 설명이다', () => {
  assert.deepEqual(parse('설명 추가 사진 촬영이 어려운 장소임'), {
    action: 'DESCRIPTION',
    text: '사진 촬영이 어려운 장소임',
  });
});

test('기타 명령', () => {
  assert.equal(parse('현장 종료').action, 'END_SITE');
  assert.equal(parse('현재 현장 알려줘').action, 'SHOW_SITE');
  assert.equal(parse('음성 촬영 종료').action, 'STOP');
  assert.equal(parse('공사 전으로 설정').action, 'CATEGORY');
  assert.equal(parse('설치 완료로 기록').action, 'CATEGORY');
  assert.equal(parse('촬영 시작').action, 'UNKNOWN');
});

test('호출어', () => {
  assert.equal(stripWakeWord('스탬프야 찍어', '스탬프'), '찍어');
  assert.equal(stripWakeWord('스탬 프 사진 찍어', '스탬프'), '사진 찍어');
  assert.equal(stripWakeWord('찍어', '스탬프'), null);
  assert.equal(stripWakeWord('야 스탬프 찍어', '스탬프'), null);
});

test('확인 대답', () => {
  assert.equal(parseConfirm('네'), 'yes');
  assert.equal(parseConfirm('아니요'), 'no');
  assert.equal(parseConfirm('네가 해'), null);
});

test('현장명 매칭', () => {
  const known = ['강릉초등학교', '강릉초등학교무선망공사', '경포중학교'];
  assert.deepEqual(matchSite('강릉 초등학교', known), { kind: 'exact', name: '강릉초등학교' });
  assert.deepEqual(matchSite('강릉초', known), { kind: 'exact', name: '강릉초등학교' });
  assert.deepEqual(matchSite('강릉초 무선망 공사', known), {
    kind: 'exact',
    name: '강릉초등학교무선망공사',
  });
  assert.deepEqual(matchSite('무선망 공사', known), {
    kind: 'similar',
    candidates: ['강릉초등학교무선망공사'],
  });
  assert.deepEqual(matchSite('주문진항', known), { kind: 'new' });
  assert.equal(tidySiteName('경포초 현장'), '경포초등학교');
});
