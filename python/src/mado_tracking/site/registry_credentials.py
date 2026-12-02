"""siteのレジストリの認証情報（launcherのregistry_secret_file）を、どのimageに渡してよいか。

認証情報は、それを発行したレジストリのためのもの。Jobを出せる人は好きなimageを指定できるので、
ほかのレジストリのimageを取るときにも渡すと、その人の置いたレジストリへ認証情報が届く。
"""

from __future__ import annotations

import re
from collections.abc import Mapping
from typing import Any

# レジストリの名前（ホスト名と任意のポート）。スキームやパスは書かない。
REGISTRY_HOST = re.compile(r"[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:[0-9]{1,5})?")
# レジストリを書かないimage（ubuntu、library/ubuntu）は、DockerのCLIと同じくDocker Hubから取る。
DOCKER_HUB = "docker.io"
DOCKER_HUB_ALIASES = frozenset({"index.docker.io", "registry-1.docker.io"})


def is_registry_host(value: str) -> bool:
    return REGISTRY_HOST.fullmatch(value.lower()) is not None


def normalized_registry(host: str) -> str:
    lowered = host.lower()
    return DOCKER_HUB if lowered in DOCKER_HUB_ALIASES else lowered


def image_registry(image: str) -> str:
    """imageの参照のレジストリ。最初の/の前が.か:を含むか、localhostなら、それがレジストリ。"""
    first, separator, _rest = image.partition("/")
    if separator and ("." in first or ":" in first or first == "localhost"):
        return normalized_registry(first)
    return DOCKER_HUB


def credentials_for_image(registry: Mapping[str, Any] | None, image: str) -> Mapping[str, Any] | None:
    """imageのレジストリが、認証情報のレジストリ（secrets.jsonのregistry.host）と同じときだけ認証情報を返す。"""
    if not registry or not isinstance(registry.get("host"), str):
        return None
    return registry if normalized_registry(registry["host"]) == image_registry(image) else None
