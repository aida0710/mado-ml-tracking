"""SDKとrunnerのプロトコルのペイロードで共有するUTCのタイムスタンプと、APIが受け付ける時刻の形。

workerのruntimeにもこのファイルだけを入れるので、標準ライブラリのほかには依存しない。
"""

import re
from datetime import UTC, date, datetime

# APIが受け付ける時刻の形（zodの`z.iso.datetime({ offset: true })`）。RFC 3339と同じく秒まで書き、
# Zか±HH:MMの時差を付ける。小数の秒の桁数は問わない。数字はASCIIだけ。
API_TIMESTAMP_PATTERN = re.compile(
    r"(?P<date>[0-9]{4}-[0-9]{2}-[0-9]{2})"
    r"T(?:[01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9](?:\.[0-9]+)?"
    r"(?:Z|[+-](?:[01][0-9]|2[0-3]):[0-5][0-9])"
)


def utc_timestamp() -> str:
    return datetime.now(UTC).isoformat().replace("+00:00", "Z")


def is_api_timestamp(text: str) -> bool:
    """APIが受け付ける形か。日付は暦にある日だけ（2月30日などは受け付けない）。"""
    match = API_TIMESTAMP_PATTERN.fullmatch(text)
    if match is None:
        return False
    try:
        date.fromisoformat(match["date"])
    except ValueError:
        return False
    return True
