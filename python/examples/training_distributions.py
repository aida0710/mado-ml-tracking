"""学習の評価のたびに、クラスごとの件数と言語ごとの誤り率を分布として記録する例。

モデルは、stepが進むほど言語ごとの誤り率が下がるだけのおもちゃ。クラスごとの件数は、偏りのある
サンプラーがここまでに出したサンプルの数（量なので``value_type="amount"``）。言語ごとの誤り率は
評価値なので``value_type="score"``にし、画面で足し合わせないようにする。numpyは要らない。

    MMT_PROJECT_ID=... MMT_EXPERIMENT_ID=... python training_distributions.py --mode offline
    mado-tracking sync      # あとで、APIに届くマシンから
"""

from __future__ import annotations

import argparse
import random
from collections import Counter

import mado_tracking

CLASSES = ("cat", "dog", "bird")
# 少ないクラスの件数を見張る例にするため、サンプラーに偏りを持たせる。
CLASS_WEIGHTS = (0.5, 0.35, 0.15)
BATCH_SIZE = 32
# 言語ごとの最初の誤り率。言語によって学習の進み方が違う例にする。
INITIAL_ERROR_RATES = {"ja": 0.40, "en": 0.30, "de": 0.45, "fr": 0.50}
# 50 stepの学習で、評価が5回になる間隔。
EVALUATION_EVERY = 10
DEFAULT_STEPS = 50


def error_rates(step: int, generator: random.Random) -> dict[str, float]:
    """stepごとに少しずつ下がる、言語ごとの誤り率（0〜1）。"""
    return {
        language: max(0.0, initial / (1 + 0.05 * step) + generator.uniform(-0.01, 0.01))
        for language, initial in INITIAL_ERROR_RATES.items()
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--mode", choices=["online", "offline", "auto"], default=None)
    parser.add_argument("--steps", type=int, default=DEFAULT_STEPS)
    arguments = parser.parse_args()

    generator = random.Random(0)
    seen_classes: Counter[str] = Counter()
    with mado_tracking.start_run(name="class-and-language-distributions", mode=arguments.mode) as run:
        for step in range(1, arguments.steps + 1):
            seen_classes.update(generator.choices(CLASSES, weights=CLASS_WEIGHTS, k=BATCH_SIZE))
            run.log_metrics({"train/loss": 1 / (1 + 0.1 * step)}, step=step)
            if step % EVALUATION_EVERY:
                continue
            # stepを省くと、最後にlog_metricsしたstepで記録する。
            run.log_distribution(
                "train/class_counts", {label: seen_classes[label] for label in CLASSES}, unit="count"
            )
            run.log_distribution(
                "eval/error_rate_by_language", error_rates(step, generator), value_type="score"
            )


if __name__ == "__main__":
    main()
