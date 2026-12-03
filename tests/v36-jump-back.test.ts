// 3.6 從別頁點進去，返回要回原來那一頁（不是固定回首頁）
import { beforeEach, describe, expect, it } from 'vitest';
import { getState, setState, goPage, jumpPage, openOverlay, HOME_PAGE, PAGES } from '../src/store';
import { handleBack, goHomeFromWidget, _resetBackLayers } from '../src/backNav';

const stats = PAGES.indexOf('統計');
const detail = PAGES.indexOf('明細');
const settings = PAGES.indexOf('設定');

beforeEach(() => {
  _resetBackLayers();
  setState({ dialog: null, overlays: [], page: HOME_PAGE, jumpBack: null });
});

describe('點進去再返回', () => {
  it('統計 → 明細：返回回統計，再按回首頁，再按離開', () => {
    goPage(stats);
    jumpPage(detail);
    expect(getState().page).toBe(detail);
    expect(handleBack()).toBe('jump');
    expect(getState().page).toBe(stats);
    expect(handleBack()).toBe('home');
    expect(handleBack()).toBe('exit');
  });
  it('期間、統計模式不會被重置', () => {
    setState({ page: stats, statsPeriod: '2026-09', statsMode: 'year', statsYear: 2025 });
    jumpPage(detail);
    handleBack();
    expect(getState()).toMatchObject({ statsPeriod: '2026-09', statsMode: 'year', statsYear: 2025 });
  });
  it('點進去之後上面開了記帳頁：先關記帳頁，再回統計', () => {
    setState({ page: stats });
    jumpPage(detail);
    openOverlay({ kind: 'entry', mode: 'expense', accountId: null });
    expect(handleBack()).toBe('overlay');
    expect(handleBack()).toBe('jump');
    expect(getState().page).toBe(stats);
  });
  it('點進去之後自己用導覽列換頁：返回照舊回首頁', () => {
    setState({ page: stats });
    jumpPage(detail);
    goPage(settings);
    expect(getState().jumpBack).toBeNull();
    expect(handleBack()).toBe('home');
  });
  it('從首頁點進去：返回本來就回首頁，不另外記', () => {
    jumpPage(detail);
    expect(getState().jumpBack).toBeNull();
    expect(handleBack()).toBe('home');
  });
  it('桌面小工具回首頁：不會卡在點進來的那一層', async () => {
    setState({ page: stats });
    jumpPage(detail);
    await goHomeFromWidget(async () => {});
    expect(getState().page).toBe(HOME_PAGE);
    expect(getState().jumpBack).toBeNull();
  });
});
