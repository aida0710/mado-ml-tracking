import { useState } from 'react';
import { narrowerThan } from '@mado/design-system/layout';
import { useMediaQuery } from '@mado/design-system/react';
import {
  readIsExperimentListCollapsed,
  rememberIsExperimentListCollapsed,
} from '../lib/experimentListCollapse';

/**
 * Experimentsの一覧を開いているか。広い画面では表の横に開いて始め、畳んだことをこのブラウザに
 * 覚える。900px未満では一覧がRunの表の上に積まれるので、最初の画面にRunが入るよう閉じて始め、
 * 実験を選んだら閉じる。
 */
export function useExperimentListOpen(): {
  isOpen: boolean;
  isNarrow: boolean;
  toggle: () => void;
  /** 実験を選んだあと。狭い画面では一覧を閉じ、選んだ実験のRunを見せる。 */
  closeAfterSelect: () => void;
} {
  const isNarrow = useMediaQuery(narrowerThan('md'));
  const [isCollapsedOnWide, setIsCollapsedOnWide] = useState(readIsExperimentListCollapsed);
  const [isOpenOnNarrow, setIsOpenOnNarrow] = useState(false);
  const isOpen = isNarrow ? isOpenOnNarrow : !isCollapsedOnWide;

  function toggle() {
    if (isNarrow) {
      setIsOpenOnNarrow(!isOpenOnNarrow);
      return;
    }
    rememberIsExperimentListCollapsed(isOpen);
    setIsCollapsedOnWide(isOpen);
  }
  return { isOpen, isNarrow, toggle, closeAfterSelect: () => setIsOpenOnNarrow(false) };
}
