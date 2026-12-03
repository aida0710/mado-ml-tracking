"""APIの分布の記録の規則（apps/api/src/services/distributionRecordService.ts）を、メモリの上で真似る。

同じ(key, step)（DatasetVersionはkey）に同じ内容なら記録済みの行を返して増やさず、違う内容なら
409 ``distribution_conflict``、1つの要求に同じものが2つあれば422 ``distribution_duplicate_item``。
これを守らないと、SDKが409を起こさないことをテストで確かめられない。
"""

from __future__ import annotations

from datetime import UTC, datetime
from uuid import uuid4

import httpx


def comparable_content(item: dict) -> dict:
    """APIが同じ記録かを比べる部分（kind・unit・内容）。記録した時刻は比べない。"""
    if item["kind"] == "categorical":
        content = {"valueType": item.get("valueType", "amount"), "categories": item["categories"]}
    else:
        content = {"edges": item["edges"], "values": item["values"]}
    return {"kind": item["kind"], "unit": item.get("unit"), **content}


def error(status: int, code: str) -> httpx.Response:
    return httpx.Response(status, json={"error": code, "code": code})


class DistributionStore:
    def __init__(self, project_id: str):
        self.project_id = project_id
        # (runId, key, step) -> Distribution
        self.run_records: dict[tuple[str, str, int], dict] = {}
        # (datasetVersionId, key) -> Distribution
        self.version_records: dict[tuple[str, str], dict] = {}
        self.run_requests: list[dict] = []

    def create_for_run(self, run_id: str, body: dict) -> httpx.Response:
        self.run_requests.append(body)
        return self._create(
            body["items"],
            identity=lambda item: (run_id, item["key"], item["step"]),
            records=self.run_records,
            source=lambda item: {"kind": "run", "runId": run_id, "step": item["step"]},
        )

    def create_for_version(self, version_id: str, body: dict) -> httpx.Response:
        return self._create(
            body["items"],
            identity=lambda item: (version_id, item["key"]),
            records=self.version_records,
            source=lambda _item: {"kind": "dataset_version", "datasetVersionId": version_id},
        )

    def keys_for_runs(self, body: dict) -> httpx.Response:
        rows: dict[tuple[str, str], dict] = {}
        for (run_id, key, step), record in self.run_records.items():
            if run_id not in body["runIds"]:
                continue
            row = rows.setdefault(
                (key, record["kind"]),
                {"key": key, "kind": record["kind"], "unit": None, "sources": set(), "maxStep": step},
            )
            row["unit"] = record["unit"]
            row["valueType"] = record.get("valueType") if record["kind"] == "categorical" else None
            row["sources"].add(run_id)
            row["maxStep"] = max(row["maxStep"], step)
        items = [
            {
                **{name: value for name, value in row.items() if name != "sources"},
                "sourceCount": len(row["sources"]),
            }
            for _identity, row in sorted(rows.items())
        ]
        return httpx.Response(200, json={"items": items})

    def list_for_version(self, version_id: str) -> httpx.Response:
        items = [
            record for (owner, _key), record in sorted(self.version_records.items()) if owner == version_id
        ]
        return httpx.Response(200, json={"items": items})

    def delete_for_version(self, version_id: str, distribution_id: str) -> httpx.Response:
        for identity, record in list(self.version_records.items()):
            if identity[0] == version_id and record["id"] == distribution_id:
                del self.version_records[identity]
                return httpx.Response(204)
        return error(404, "not_found")

    def _create(self, items: list[dict], *, identity, records: dict, source) -> httpx.Response:
        identities = [identity(item) for item in items]
        if len(set(identities)) != len(identities):
            return error(422, "distribution_duplicate_item")
        # 1つでも衝突すれば、要求の全体を記録しない（APIは1つのtransactionで書く）。
        for item, item_identity in zip(items, identities, strict=True):
            recorded = records.get(item_identity)
            if recorded and comparable_content(recorded) != comparable_content(item):
                return error(409, "distribution_conflict")
        created = []
        for item, item_identity in zip(items, identities, strict=True):
            if item_identity not in records:
                now = datetime.now(UTC).isoformat().replace("+00:00", "Z")
                content = comparable_content(item)
                records[item_identity] = {
                    "id": str(uuid4()),
                    "projectId": self.project_id,
                    "key": item["key"],
                    **content,
                    "source": source(item),
                    "timestamp": item.get("timestamp") or now,
                    "createdAt": now,
                }
            created.append(records[item_identity])
        return httpx.Response(201, json={"items": created})
