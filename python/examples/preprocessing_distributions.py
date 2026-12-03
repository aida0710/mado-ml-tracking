"""前処理の途中で、言語ごとの残った時間、除いた理由ごとの件数、区間の長さのヒストグラムを記録する例。

入力の区間（言語と長さ）を一定の件数ずつ処理し、そのたびにここまでの合計を記録する。実際の
前処理では、15分おきなどの間隔で記録すると、言語ごとの推移を1枚の図で見られる。区間の長さは
``count_histogram``で固定の区間の端に数えるので、記録ごとの棒を同じ横軸で比べられる。numpyは
要らない。

    MMT_PROJECT_ID=... MMT_EXPERIMENT_ID=... python preprocessing_distributions.py --mode offline
    mado-tracking sync      # あとで、APIに届くマシンから
"""

from __future__ import annotations

import argparse
import random
from collections import Counter

import mado_tracking
from mado_tracking import count_histogram

LANGUAGES = ("ja", "en", "de", "fr", "es")
# これより短い区間と長い区間は、学習に使わないものとして除く。
MIN_SEGMENT_SECONDS = 1.0
MAX_SEGMENT_SECONDS = 30.0
REMOVAL_REASONS = ("too_short", "too_long")
# 残す区間の長さの範囲を、短い区間ほど細かく分ける。
SEGMENT_SECONDS_EDGES = [1.0, 2.0, 5.0, 10.0, 20.0, 30.0]
SEGMENTS_PER_CHUNK = 500
DEFAULT_CHUNKS = 6
SECONDS_PER_HOUR = 3600


def removal_reason(seconds: float) -> str | None:
    if seconds < MIN_SEGMENT_SECONDS:
        return "too_short"
    if seconds > MAX_SEGMENT_SECONDS:
        return "too_long"
    return None


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--mode", choices=["online", "offline", "auto"], default=None)
    parser.add_argument("--chunks", type=int, default=DEFAULT_CHUNKS)
    arguments = parser.parse_args()

    generator = random.Random(0)
    kept_seconds: Counter[str] = Counter()
    removed_segments: Counter[str] = Counter()
    kept_lengths: list[float] = []
    with mado_tracking.start_run(
        name="preprocessing-distributions", kind="processing", mode=arguments.mode
    ) as run:
        for chunk in range(arguments.chunks):
            for _ in range(SEGMENTS_PER_CHUNK):
                language = generator.choice(LANGUAGES)
                seconds = generator.lognormvariate(1.5, 0.9)
                if reason := removal_reason(seconds):
                    removed_segments[reason] += 1
                    continue
                kept_seconds[language] += seconds
                kept_lengths.append(seconds)
            run.log_metrics({"kept_hours": sum(kept_seconds.values()) / SECONDS_PER_HOUR}, step=chunk)
            # stepを省くと、最後にlog_metricsしたstep（ここではchunk）で記録する。
            run.log_distribution(
                "kept_hours_by_language",
                {language: kept_seconds[language] / SECONDS_PER_HOUR for language in LANGUAGES},
                unit="hours",
            )
            run.log_distribution(
                "removed_segments_by_reason",
                {reason: removed_segments[reason] for reason in REMOVAL_REASONS},
                unit="count",
            )
            lengths = count_histogram(kept_lengths, edges=SEGMENT_SECONDS_EDGES)
            run.log_histogram(
                "kept_segment_seconds", edges=lengths.edges, values=lengths.values, unit="seconds"
            )


if __name__ == "__main__":
    main()
