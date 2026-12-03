"""データセットのバージョンの中身の内訳（言語ごとの時間、長さの分布など）。keyごとに1つ。"""

from __future__ import annotations

from collections.abc import Iterable, Mapping
from typing import TYPE_CHECKING, Any

from .api_paths import path_id
from .distribution_inputs import DistributionValueType, categorical_input, histogram_input

if TYPE_CHECKING:
    from .client import Client


def log_dataset_version_distribution(
    client: Client,
    project_id: str,
    dataset_id: str,
    version_id: str,
    *,
    key: str,
    values: Mapping[str, float],
    unit: str | None = None,
    value_type: DistributionValueType = "amount",
) -> dict[str, Any]:
    """バージョンに、ラベル→値の分布を付ける。値と``value_type``の決まりは``Run.log_distribution``と同じ。

    同じkeyに同じ内容を送り直すと付けたものを返し、違う内容なら409 ``distribution_conflict``に
    なる（直すときは``delete_dataset_version_distribution``で消してから付け直す）。
    """
    item = categorical_input(key, values, unit=unit, value_type=value_type)
    path = _distributions_path(client, project_id, dataset_id, version_id)
    return _log_dataset_version_distribution(client, path, item)


def log_dataset_version_histogram(
    client: Client,
    project_id: str,
    dataset_id: str,
    version_id: str,
    *,
    key: str,
    edges: Iterable[float],
    values: Iterable[float],
    unit: str | None = None,
) -> dict[str, Any]:
    """バージョンに、区間ごとの値を付ける。区間の決まりは``Run.log_histogram``と同じ。"""
    item = histogram_input(key, edges=edges, values=values, unit=unit)
    path = _distributions_path(client, project_id, dataset_id, version_id)
    return _log_dataset_version_distribution(client, path, item)


def dataset_version_distributions(
    client: Client, project_id: str, dataset_id: str, version_id: str
) -> list[dict[str, Any]]:
    """バージョンに付けた分布をkey順に読む。"""
    listing = client.request(
        "GET", _distributions_path(client, project_id, dataset_id, version_id), retryable=True
    )
    return [dict(item) for item in listing["items"]]


def delete_dataset_version_distribution(
    client: Client, project_id: str, dataset_id: str, version_id: str, *, distribution_id: str
) -> None:
    """計算を誤った分布を消す。消したことは監査ログに残る。"""
    # 再試行しない。最初の試行で既に消えた分布の削除を送り直すと404になる。
    client.request(
        "DELETE",
        f"{_distributions_path(client, project_id, dataset_id, version_id)}/{path_id(distribution_id)}",
    )


def _log_dataset_version_distribution(client: Client, path: str, item: dict[str, Any]) -> dict[str, Any]:
    # 同じkeyに同じ内容なら付けたものが返るので、応答が失われても再試行できる。
    created = client.request("POST", path, json={"items": [item]}, retryable=True)
    return dict(created["items"][0])


def _distributions_path(client: Client, project_id: str, dataset_id: str, version_id: str) -> str:
    return client.project_path(
        project_id, f"datasets/{path_id(dataset_id)}/versions/{path_id(version_id)}/distributions"
    )
