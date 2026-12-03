from __future__ import annotations

import random
import subprocess
import sys

import numpy as np
import pytest

from mado_tracking import ConfigurationError, count_histogram


@pytest.mark.parametrize("bins", [1, 3, 10, 64])
def test_counts_with_a_number_of_bins_match_numpy_histogram(bins):
    generator = random.Random(bins)
    samples = [generator.lognormvariate(1.0, 0.6) for _ in range(500)]

    histogram = count_histogram(samples, bins=bins)

    counts, edges = np.histogram(samples, bins=bins)
    assert histogram.values == counts.astype(float).tolist()
    assert histogram.edges == edges.tolist()


def test_weights_are_summed_per_bin_like_numpy():
    samples = [0.2, 0.4, 1.5, 2.9, 3.0]
    weights = [1.0, 2.5, 0.5, 4.0, 1.0]

    histogram = count_histogram(samples, bins=3, weights=weights)

    counts, edges = np.histogram(samples, bins=3, weights=weights)
    assert histogram.values == counts.tolist() and histogram.edges == edges.tolist()


def test_explicit_edges_include_the_lower_edge_close_the_last_bin_and_skip_samples_outside():
    histogram = count_histogram([-1, 0, 0.5, 1, 1.5, 2, 2.0001], edges=[0, 1, 2])

    assert histogram.edges == [0.0, 1.0, 2.0]
    # 0は最初の区間、1は2つ目の区間（下端）、2は最後の区間（上端を含む）。-1と2.0001は数えない。
    assert histogram.values == [2.0, 3.0]
    assert histogram.values == np.histogram([-1, 0, 0.5, 1, 1.5, 2, 2.0001], bins=[0, 1, 2])[0].tolist()


def test_samples_with_a_single_value_get_a_range_of_one_around_it_like_numpy():
    histogram = count_histogram([4.0, 4.0, 4.0], bins=2)

    assert histogram.edges == [3.5, 4.0, 4.5] == np.histogram([4.0] * 3, bins=2)[1].tolist()
    assert histogram.values == [0.0, 3.0]


def test_empty_samples_need_edges():
    assert count_histogram([], edges=[0, 1]).values == [0.0]
    with pytest.raises(ConfigurationError, match="pass edges instead"):
        count_histogram([], bins=4)


@pytest.mark.parametrize(
    ("arguments", "message"),
    [
        ({}, "either bins or edges"),
        ({"bins": 2, "edges": [0, 1]}, "either bins or edges"),
        ({"bins": 0}, "between 1 and 1000"),
        ({"bins": 1001}, "between 1 and 1000"),
        ({"bins": True}, "between 1 and 1000"),
        ({"edges": [1, 0]}, "strictly increasing"),
        ({"bins": 2, "weights": [1.0]}, "one weight per sample"),
        ({"bins": 2, "weights": [1.0, -1.0]}, "must not be negative"),
    ],
)
def test_invalid_arguments_are_configuration_errors(arguments, message):
    with pytest.raises(ConfigurationError, match=message):
        count_histogram([1.0, 2.0], **arguments)


def test_non_finite_samples_are_refused():
    with pytest.raises(ConfigurationError, match="finite"):
        count_histogram([1.0, float("nan")], bins=2)


def test_a_range_too_narrow_for_the_bins_is_refused_instead_of_sending_repeated_edges():
    with pytest.raises(ConfigurationError, match="strictly increasing"):
        count_histogram([1e16, 1e16 + 2], bins=1000)


WITHOUT_NUMPY_SCRIPT = """
import sys

class BlockNumpy:
    def find_spec(self, name, path=None, target=None):
        if name.split(".")[0] == "numpy":
            raise ImportError("numpy is not installed")
        return None

sys.meta_path.insert(0, BlockNumpy())
from mado_tracking import count_histogram

histogram = count_histogram([0.5, 1.2, 3.9, 4.0], bins=2)
assert "numpy" not in sys.modules
print(histogram.edges, histogram.values)
"""


def test_counting_works_without_numpy():
    completed = subprocess.run(
        [sys.executable, "-c", WITHOUT_NUMPY_SCRIPT], capture_output=True, text=True, check=False
    )

    assert completed.returncode == 0, completed.stderr
    assert completed.stdout.strip() == "[0.5, 2.25, 4.0] [2.0, 2.0]"
