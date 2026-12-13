// node --test scripts/test-voice-command.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeUtterance,
  parseConfirm,
  parseSheetCommand,
  spokenMarks,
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
    assert.deepEqual(parse(text), { action: 'CAPTURE_WITH_SITE', siteName: site, quick: /저장|넣어/.test(text) }, text);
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

test('방금 사진 보기와 닫기', () => {
  for (const text of ['방금 사진 보여줘', '방금 찍은 사진 보여 줘', '마지막 사진 확인', '직전 사진 보기']) {
    assert.equal(parse(text).action, 'SHOW_LAST', text);
  }
  for (const text of ['닫아', '닫아줘', '사진 닫기']) {
    assert.equal(parse(text).action, 'CLOSE_PHOTO', text);
  }
  assert.equal(parse('문 닫아야 해').action, 'UNKNOWN');
});

test('설명 추가만 말하면 빈 설명', () => {
  assert.deepEqual(parse('설명 추가'), { action: 'DESCRIPTION', text: '' });
  assert.deepEqual(parse('메모 추가 배선 정리 필요'), { action: 'DESCRIPTION', text: '배선 정리 필요' });
});

test('이전 사진 불러오기 표현', () => {
  for (const text of [
    '방금전 찍은 사진 불러줘',
    '방금 전에 찍은 사진 불러 줘',
    '조금 전 사진 보여줘',
    '아까 찍은 사진 불러와',
    '이전 사진 보여주고',
  ]) {
    assert.equal(parse(text).action, 'SHOW_LAST', text);
  }
  assert.equal(parse('어제 찍은 사진 불러줘').action, 'UNKNOWN');
});

test('메모에 ~ 넣어줘', () => {
  const cases = {
    '메모에 선정리 필요 넣어줘': '선정리 필요',
    '메모에 선 정리 필요 추가해 줘': '선 정리 필요',
    '설명에 누수 확인이라고 적어줘': '누수 확인',
    '내용에다 배선 교체 써줘': '배선 교체',
    '메모에 추가 배선 필요 입력해줘': '추가 배선 필요',
  };
  for (const [text, memo] of Object.entries(cases)) {
    assert.deepEqual(parse(text), { action: 'DESCRIPTION', text: memo }, text);
  }
});

test('찍어는 저장 화면, 한 장 더는 바로 저장', () => {
  for (const text of ['찍어', '찍고', '사진 찍고', '사진 찍어줘', '촬영']) {
    assert.deepEqual(parse(text), { action: 'CAPTURE', quick: false }, text);
  }
  for (const text of ['한 장 더', '하나 더 찍어', '한 장 더 찍어']) {
    assert.deepEqual(parse(text), { action: 'CAPTURE', quick: true }, text);
  }
});

test('저장 화면 명령', () => {
  const fields = [
    { key: 'title', names: ['작업명', '제목'] },
    { key: 'place', names: ['장소', '위치'] },
    { key: 'memo', names: ['작업내용', '메모', '설명', '내용'] },
    { key: 'extra1', names: ['구분'] },
  ];
  const sheet = (text) => parseSheetCommand(normalizeUtterance(text), fields);
  assert.deepEqual(sheet('저장'), { type: 'save' });
  assert.deepEqual(sheet('저장해 줘'), { type: 'save' });
  assert.deepEqual(sheet('취소'), { type: 'discard' });
  assert.deepEqual(sheet('다시 찍어'), { type: 'discard' });
  assert.deepEqual(sheet('장소 본관 3층 복도'), { type: 'field', key: 'place', value: '본관 3층 복도' });
  assert.deepEqual(sheet('제목은 무선 AP 설치'), { type: 'field', key: 'title', value: '무선 AP 설치' });
  assert.deepEqual(sheet('작업 내용 배선 정리'), { type: 'field', key: 'memo', value: '배선 정리' });
  assert.deepEqual(sheet('메모에 선정리 필요 넣어줘'), { type: 'field', key: 'memo', value: '선정리 필요' });
  assert.deepEqual(sheet('구분에 사무라고 적어줘'), { type: 'field', key: 'extra1', value: '사무' });
  assert.deepEqual(sheet('장소'), { type: 'target', key: 'place' });
  assert.deepEqual(sheet('장소 지워'), { type: 'clear', key: 'place' });
  assert.deepEqual(sheet('장소가 좋네'), { type: 'unknown' });
  assert.deepEqual(sheet('오늘 날씨 좋다'), { type: 'unknown' });
});

test('칸 이름의 가운뎃점과 말로 하는 가운뎃점', () => {
  const fields = [
    { key: 'extra2', names: ['원인·추정'] },
    { key: 'memo', names: ['메모'] },
  ];
  const sheet = (text) => parseSheetCommand(normalizeUtterance(text), fields);
  assert.deepEqual(sheet('원인 추정 배선 노후'), { type: 'field', key: 'extra2', value: '배선 노후' });
  assert.deepEqual(sheet('원인추정에 누수 넣어줘'), { type: 'field', key: 'extra2', value: '누수' });
  assert.deepEqual(sheet('메모 전기 가운뎃점 통신'), { type: 'field', key: 'memo', value: '전기·통신' });
  assert.equal(spokenMarks('전기가운데 점통신 중점 점검'), '전기·통신 중점 점검');
});
