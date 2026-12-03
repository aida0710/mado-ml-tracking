"""標本（区間の長さ、トークン長など）を、区間ごとの値に数える。numpyが無くても動く。"""

from __future__ import annotations

import bisect
from collections.abc import Iterable, Sequence
from dataclasses import dataclass

from .distribution_inputs import (
    DISTRIBUTION_MAX_BINS,
    finite_number,
    histogram_edges,
    non_negative_value,
)
from .errors import ConfigurationError

# 標本がすべて同じ値のとき、その値を中心にこの幅の区間にする。numpy.histogramと同じ。
SINGLE_VALUE_HALF_WIDTH = 0.5


@dataclass(frozen=True)
class Histogram:
    """``Run.log_histogram(key, edges=histogram.edges, values=histogram.values)``にそのまま渡せる。"""

    edges: list[float]
    values: list[float]


def count_histogram(
    samples: Iterable[float],
    *,
    bins: int | None = None,
    edges: Sequence[float] | None = None,
    weights: Iterable[float] | None = None,
) -> Histogram:
    """samplesを区間ごとに数える（weightsを渡せば、件数の代わりに重みを足す）。

    ``bins``（区間の数）か``edges``（区間の端）のどちらか1つを渡す。区間は
    ``[edges[i], edges[i+1])``で、最後の区間だけ上端を含む。``bins``は標本の最小から最大までを
    等分し、標本がすべて同じ値なら、その値の前後0.5ずつを1つの範囲にする。``edges``の範囲の外の
    標本は数えない。標本と重みは有限、重みは0以上（分布の値は0以上）。区間の決め方と数え方は
    ``numpy.histogram``と同じ。ただし標本が空で``bins``を渡すと、範囲を決められないのでエラーにする。
    """
    sample_list = [finite_number(sample, label="sample") for sample in samples]
    weight_list = _weights(weights, sample_count=len(sample_list))
    if (bins is None) == (edges is None):
        raise ConfigurationError("Pass either bins or edges")
    edge_list = histogram_edges(edges) if edges is not None else _even_edges(sample_list, bins)
    values: list[float] = [0.0] * (len(edge_list) - 1)
    last_bin = len(values) - 1
    for sample, weight in zip(sample_list, weight_list, strict=True):
        if not edge_list[0] <= sample <= edge_list[-1]:
            continue
        # bisect_rightは、区間の下端と同じ値をその区間に入れる。上端と同じ値は最後の区間に入れる。
        values[min(bisect.bisect_right(edge_list, sample) - 1, last_bin)] += weight
    return Histogram(edges=edge_list, values=values)


def _weights(weights: Iterable[float] | None, *, sample_count: int) -> list[float]:
    if weights is None:
        return [1.0] * sample_count
    weight_list = [non_negative_value(weight, label="weight") for weight in weights]
    if len(weight_list) != sample_count:
        raise ConfigurationError(f"Pass one weight per sample, not {len(weight_list)} for {sample_count}")
    return weight_list


def _even_edges(samples: list[float], bins: int | None) -> list[float]:
    if isinstance(bins, bool) or not isinstance(bins, int) or not 1 <= bins <= DISTRIBUTION_MAX_BINS:
        raise ConfigurationError(f"bins must be an integer between 1 and {DISTRIBUTION_MAX_BINS}")
    if not samples:
        raise ConfigurationError("bins needs at least one sample to find the range; pass edges instead")
    lowest, highest = min(samples), max(samples)
    if lowest == highest:
        lowest, highest = lowest - SINGLE_VALUE_HALF_WIDTH, highest + SINGLE_VALUE_HALF_WIDTH
    # numpy.linspaceと同じ計算にして、端の値とどの区間に入るかをnumpy.histogramと揃える。
    # 値の大きさに比べて範囲が狭すぎると端が重なるので、そのときはhistogram_edgesが断る。
    width = (highest - lowest) / bins
    return histogram_edges([lowest + index * width for index in range(bins)] + [highest])
