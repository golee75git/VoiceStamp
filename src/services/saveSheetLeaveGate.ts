/**
 * 스탬프 저장 시트가 열려 있을 때만 나가는 확인을 연결한다.
 * 참여 링크처럼 저장 시트 밖에서 화면이 바뀌는 경로가 이 확인을 거친다.
 * 되돌리: restore-save-sheet-leave.bat
 */

type SaveSheetLeaveAsk = () => Promise<boolean>;

let leaveAsk: SaveSheetLeaveAsk | null = null;

export function bindSaveSheetLeaveAsk(next: SaveSheetLeaveAsk | null): void {
  leaveAsk = next;
}

/** 저장 시트가 없으면 바로 통과한다. 있으면 확인 결과. */
export function askSaveSheetLeave(): Promise<boolean> {
  if (!leaveAsk) {
    return Promise.resolve(true);
  }
  return leaveAsk();
}
