"""Runのstepごとに分布（Distribution）を記録する。stepを省いたときは409にならないstepを選ぶ。"""

from __future__ import annotations

from collections.abc import Callable, Iterable, Mapping
from typing import TYPE_CHECKING, Any

from .distribution_inputs import (
    DistributionValueType,
    categorical_input,
    histogram_input,
    validate_distribution_timestamp,
)
from .media import validate_step

if TYPE_CHECKING:
    from .run import Run


class RunDistributionSteps:
    """keyごとに、このRunで分布を記録した最大のstep。stepを省いた記録のstepを決める。

    APIにある記録のstepは、作るときに渡されなければ、最初にstepを省いたときに1回だけ読み
    （``POST /distributions/keys``の``maxStep``）、以後は手元で数える。spoolに書くRunはAPIを
    見ないので、手元の記録だけで数える。
    """

    def __init__(self, recorded_steps: Mapping[str, int] | None = None):
        self._last_steps: dict[str, int] = {}
        self._recorded_steps_read = recorded_steps is not None
        for key, step in (recorded_steps or {}).items():
            self.record(key, step)

    def default_step(
        self, key: str, *, current_step: int, read_recorded_steps: Callable[[], Mapping[str, int]]
    ) -> int:
        """current_stepと、そのkeyに最後に記録したstep + 1（無ければ0）の大きい方。"""
        if not self._recorded_steps_read:
            for recorded_key, recorded_step in read_recorded_steps().items():
                self.record(recorded_key, recorded_step)
            self._recorded_steps_read = True
        last_step = self._last_steps.get(key)
        return max(current_step, 0 if last_step is None else last_step + 1)

    def record(self, key: str, step: int) -> None:
        self._last_steps[key] = max(step, self._last_steps.get(key, -1))


def log_distribution(
    run: Run,
    key: str,
    values: Mapping[str, float],
    *,
    step: int | None = None,
    unit: str | None = None,
    value_type: DistributionValueType = "amount",
    timestamp: str | None = None,
) -> dict[str, Any]:
    """stepに、ラベル→値の分布（言語ごとの時間、クラスごとの件数など）を記録する。

    ラベルは文字列で、並びはvaluesの順のまま。値は有限で0以上。``value_type``は、値が時間・件数の
    ような量なら``"amount"``（合計・割合・「その他」へのまとめができる）、言語ごとの誤り率のような
    評価値なら``"score"``（足し合わせない）。``unit``は軸に添える短い単位（``"hours"``など）。

    ``step``を省くと、``current_step``（このRunでlog_metricsしたメトリクスの最大のstep）と、
    このRunでそのkeyに最後に記録したstep + 1（無ければ0）の大きい方を使う。学習ではメトリクスの
    stepに揃い、同じkeyを続けて記録しても409にならない。APIにある記録のstepは、最初に省いたときに
    1回だけ読む（``mode="auto"``で再開したRunは、再開の直後に読む）。

    ``timestamp``を省くと、オンラインではAPIが受け取った時刻、オフラインではspoolに書いた時刻で
    記録する。渡すなら``2026-01-02T03:04:05Z``のように秒と時差（Zか±HH:MM）まで書く。
    オンラインでは記録した分布を、オフラインではspoolに書いた項目を返す。
    """
    item = categorical_input(key, values, unit=unit, value_type=value_type)
    return _log_run_distribution(run, item, step=step, timestamp=timestamp)


def log_histogram(
    run: Run,
    key: str,
    *,
    edges: Iterable[float],
    values: Iterable[float],
    step: int | None = None,
    unit: str | None = None,
    timestamp: str | None = None,
) -> dict[str, Any]:
    """stepに、区間ごとの値（区間の長さのヒストグラムなど）を記録する。

    区間は``[edges[i], edges[i+1])``で、最後の区間だけ上端を含む。edgesはvaluesより1つ多く、
    有限で狭義単調増加。値は有限で0以上。標本から数えるときは``count_histogram``を使う。
    ``step``と``timestamp``を省いたときの扱いは``log_distribution``と同じ。
    """
    item = histogram_input(key, edges=edges, values=values, unit=unit)
    return _log_run_distribution(run, item, step=step, timestamp=timestamp)


def _log_run_distribution(
    run: Run, item: dict[str, Any], *, step: int | None, timestamp: str | None
) -> dict[str, Any]:
    # 省いた時刻は送らず、APIが受け取った時刻にする。APIは送られた時刻だけを、先に進みすぎて
    # いないか確かめるので、時計が進んでいるマシンでも断られない。
    if timestamp is not None:
        item = {**item, "timestamp": validate_distribution_timestamp(timestamp)}
    steps = run._distribution_steps
    if step is None:
        chosen_step = steps.default_step(
            item["key"],
            current_step=run.current_step,
            # 呼ぶときのtransportから読む。start_run(mode="auto")は、Runを作ったあとでtransportを差し替える。
            read_recorded_steps=run.transport.recorded_distribution_steps,
        )
    else:
        chosen_step = validate_step(step)
    (recorded,) = run.transport.log_distributions([{**item, "step": chosen_step}])
    steps.record(item["key"], chosen_step)
    return recorded
