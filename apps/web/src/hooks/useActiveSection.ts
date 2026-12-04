import { useEffect, useState } from 'react';

// 画面の上端からこの割合までに入った節を「今読んでいる節」とみなす。見出しが上部バーのすぐ下に
// 来たときに切り替わり、下の方にちらりと見えただけの節には移らない。
const READING_BAND_ROOT_MARGIN = '0px 0px -70% 0px';

/**
 * ページの中の節（要素のid）のうち、今読んでいるもの。節の目次で今いる場所を示すのに使う。
 * どの節も読む帯に無い（節の間の余白にいる）ときは、最後に読んでいた節のままにする。
 */
export function useActiveSection(sectionIds: readonly string[]): string | null {
  const [activeId, setActiveId] = useState<string | null>(sectionIds[0] ?? null);
  const idsKey = sectionIds.join('\n');
  useEffect(() => {
    const ids = idsKey ? idsKey.split('\n') : [];
    const elements = ids
      .map((id) => document.getElementById(id))
      .filter((element): element is HTMLElement => element !== null);
    if (!elements.length || typeof IntersectionObserver === 'undefined') return;
    const visible = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target.id);
          else visible.delete(entry.target.id);
        }
        const first = ids.find((id) => visible.has(id));
        if (first) setActiveId(first);
      },
      { rootMargin: READING_BAND_ROOT_MARGIN },
    );
    for (const element of elements) observer.observe(element);
    return () => observer.disconnect();
  }, [idsKey]);
  return activeId;
}
