"""分布（Distribution）の記録の入力を組み立て、APIが断る形を送る前に手元で断る。

上限と規則は`docs/api-contract.md`の「分布」（`packages/contracts/src/distributions.ts`）に合わせる。
オフラインのspoolに書いたあとでsyncが422で止まらないよう、Runにもデータセットのバージョンにも同じ
確認をかける。
"""

from __future__ import annotations

import math
import numbers
import re
from collections.abc import Iterable, Mapping
from typing import Any, Literal

from .errors import ConfigurationError
from .timestamps import is_api_timestamp

DistributionValueType = Literal["amount", "score"]
DISTRIBUTION_VALUE_TYPES: tuple[DistributionValueType, ...] = ("amount", "score")

# メトリクスのキーと同じ長さまで（DISTRIBUTION_KEY_MAX_LENGTH）。
DISTRIBUTION_KEY_MAX_LENGTH = 250
DISTRIBUTION_LABEL_MAX_LENGTH = 200
# 軸の名前に添える短い単位（`hours`、`count`）。
DISTRIBUTION_UNIT_MAX_LENGTH = 32
# 言語やクラスの数に足り、1つの記録をAPIのDBの1行に収められる数。
DISTRIBUTION_MAX_CATEGORIES = 1000
DISTRIBUTION_MAX_BINS = 1000
# 1回のPOSTで送れる記録の数（DISTRIBUTION_MAX_ITEMS_PER_REQUEST）。
DISTRIBUTION_MAX_ITEMS_PER_REQUEST = 100

CONTROL_CHARACTERS = re.compile(r"[\x00-\x1f\x7f]")


def categorical_input(
    key: str,
    values: Mapping[str, float],
    *,
    unit: str | None,
    value_type: DistributionValueType,
) -> dict[str, Any]:
    """ラベル→値の分布の入力（DistributionInput）。ラベルの並びはmappingの順のまま送る。"""
    if not isinstance(values, Mapping):
        raise ConfigurationError("Distribution values must be a mapping of label to value")
    if value_type not in DISTRIBUTION_VALUE_TYPES:
        raise ConfigurationError(f"value_type must be one of {', '.join(DISTRIBUTION_VALUE_TYPES)}")
    if not 1 <= len(values) <= DISTRIBUTION_MAX_CATEGORIES:
        raise ConfigurationError(f"A distribution needs 1-{DISTRIBUTION_MAX_CATEGORIES} categories")
    categories = []
    for label, value in values.items():
        if not isinstance(label, str) or not 1 <= api_length(label) <= DISTRIBUTION_LABEL_MAX_LENGTH:
            raise ConfigurationError(
                f"Distribution label {label!r} must be a string of 1-{DISTRIBUTION_LABEL_MAX_LENGTH} "
                "characters; convert class ids with str()"
            )
        categories.append({"label": label, "value": non_negative_value(value, label=f"label {label!r}")})
    return {
        **_input_header(key, unit),
        "kind": "categorical",
        "valueType": value_type,
        "categories": categories,
    }


def histogram_input(
    key: str, *, edges: Iterable[float], values: Iterable[float], unit: str | None
) -> dict[str, Any]:
    """区間ごとの値の入力（DistributionInput）。区間は`[edges[i], edges[i+1])`で、最後だけ上端を含む。"""
    edge_list = histogram_edges(edges)
    value_list = [non_negative_value(value, label=f"bin {index}") for index, value in enumerate(values)]
    if len(edge_list) != len(value_list) + 1:
        raise ConfigurationError(
            f"A histogram needs one more edge than values, not {len(edge_list)} edges "
            f"and {len(value_list)} values"
        )
    return {**_input_header(key, unit), "kind": "histogram", "edges": edge_list, "values": value_list}


def histogram_edges(edges: Iterable[float]) -> list[float]:
    """有限で狭義単調増加の区間の端（2〜DISTRIBUTION_MAX_BINS+1個）。"""
    edge_list = [finite_number(edge, label="histogram edge") for edge in edges]
    if not 2 <= len(edge_list) <= DISTRIBUTION_MAX_BINS + 1:
        raise ConfigurationError(f"A histogram needs 1-{DISTRIBUTION_MAX_BINS} bins")
    if any(lower >= upper for lower, upper in zip(edge_list, edge_list[1:], strict=False)):
        raise ConfigurationError("Histogram edges must be strictly increasing")
    return edge_list


def validate_distribution_timestamp(timestamp: str) -> str:
    """呼び出し側が渡したRunの分布の記録の時刻。APIが受け付ける形（秒と時差まで）でなければ断る。"""
    if not isinstance(timestamp, str) or not is_api_timestamp(timestamp):
        raise ConfigurationError(
            f"Distribution timestamp {timestamp!r} must be an ISO 8601 time with seconds and a UTC "
            "offset, such as 2026-01-02T03:04:05Z or 2026-01-02T12:04:05+09:00"
        )
    return timestamp


def validate_distribution_key(key: str) -> None:
    if not isinstance(key, str) or not 1 <= api_length(key) <= DISTRIBUTION_KEY_MAX_LENGTH:
        raise ConfigurationError(f"A distribution key must be 1-{DISTRIBUTION_KEY_MAX_LENGTH} characters")
    if CONTROL_CHARACTERS.search(key):
        raise ConfigurationError(f"Distribution key {key!r} must not contain control characters")


def api_length(text: str) -> int:
    """APIが数える文字数。JavaScriptの文字列の長さ（UTF-16の単位）なので、絵文字などは2と数える。"""
    return len(text.encode("utf-16-le")) // 2


def finite_number(value: Any, *, label: str) -> float:
    """numpyの値も含む実数をfloatにする。真偽値と文字列は数として受け付けない。"""
    if isinstance(value, bool) or not isinstance(value, numbers.Real):
        raise ConfigurationError(f"The {label} must be a number, not {type(value).__name__}")
    number = float(value)
    if not math.isfinite(number):
        raise ConfigurationError(f"The {label} must be finite")
    return number


def non_negative_value(value: Any, *, label: str) -> float:
    """分布は量の内訳なので、値は有限で0以上（割合と積み上げを常に求められる）。"""
    number = finite_number(value, label=f"value of {label}")
    if number < 0:
        raise ConfigurationError(f"The value of {label} must not be negative")
    return number


def _input_header(key: str, unit: str | None) -> dict[str, Any]:
    validate_distribution_key(key)
    if unit is not None and (
        not isinstance(unit, str) or not 1 <= api_length(unit) <= DISTRIBUTION_UNIT_MAX_LENGTH
    ):
        raise ConfigurationError(f"unit must be None or 1-{DISTRIBUTION_UNIT_MAX_LENGTH} characters")
    return {"key": key, "unit": unit}
