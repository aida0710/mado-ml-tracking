import { describe, expect, it } from 'vitest';
import { pickReadingSection, type SectionPosition } from './readingSection';

// 上部バー（49px）の下16pxに頭が来る節。目次から移ると、頭は65pxの位置に来る。
const LANDING_TOP = 65;
const section = (id: string, top: number): SectionPosition => ({
  id,
  top,
  landingTop: LANDING_TOP,
});
const middleOfPage = {
  viewportHeight: 900,
  isAtPageEnd: false,
  targetId: null,
};

describe('今読んでいる節', () => {
  it('目次から移った節を示し、上に少し残る前の節の終わりでは示さない', () => {
    const sections = [section('members', -400), section('groups', LANDING_TOP), section('tokens', 600)];
    expect(pickReadingSection({ ...middleOfPage, sections })).toBe('groups');
  });

  it('見出しのすぐ下で止めたスクロールでも、その節を示す', () => {
    const sections = [section('members', -400), section('groups', LANDING_TOP + 7)];
    expect(pickReadingSection({ ...middleOfPage, sections })).toBe('groups');
  });

  it('次の節の頭がまだ下にあれば、前の節を読み続けている', () => {
    const sections = [section('members', -400), section('groups', 300)];
    expect(pickReadingSection({ ...middleOfPage, sections })).toBe('members');
  });

  it('ページの上端では、頭が下にあっても先頭の節を示す', () => {
    const sections = [section('project', 180), section('usage', 700)];
    expect(pickReadingSection({ ...middleOfPage, sections })).toBe('project');
  });

  it('ページの終わりでは、目次で選んだ節の頭が見えていればそれを示す', () => {
    const sections = [section('notifications', -200), section('audit', 400), section('archive', 700)];
    expect(
      pickReadingSection({
        sections,
        viewportHeight: 900,
        isAtPageEnd: true,
        targetId: 'audit',
      }),
    ).toBe('audit');
  });

  it('ページの終わりまでスクロールしたら、頭が見えている最後の節を示す', () => {
    const sections = [section('notifications', -200), section('audit', 400), section('archive', 700)];
    expect(
      pickReadingSection({
        sections,
        viewportHeight: 900,
        isAtPageEnd: true,
        targetId: null,
      }),
    ).toBe('archive');
  });

  it('ページの終わりでも頭が1つも見えない長い節の中なら、上がってきた最後の節を示す', () => {
    const sections = [section('notifications', -1600), section('audit', -300)];
    expect(
      pickReadingSection({
        sections,
        viewportHeight: 900,
        isAtPageEnd: true,
        targetId: 'notifications',
      }),
    ).toBe('audit');
  });

  it('横に並べた節は、目次で選んだほうを示す', () => {
    const sections = [
      section('project', LANDING_TOP),
      section('usage', LANDING_TOP),
      section('members', 600),
    ];
    expect(pickReadingSection({ ...middleOfPage, sections, targetId: 'usage' })).toBe('usage');
  });

  it('横に並べた節を目次で選んでいなければ、並びの最初の節を示す', () => {
    const sections = [
      section('project', LANDING_TOP),
      section('usage', LANDING_TOP),
      section('members', 600),
    ];
    expect(pickReadingSection({ ...middleOfPage, sections, targetId: 'members' })).toBe('project');
  });

  it('節が無ければ何も示さない', () => {
    expect(pickReadingSection({ ...middleOfPage, sections: [] })).toBeNull();
  });
});
