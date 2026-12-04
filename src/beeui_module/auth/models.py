from __future__ import annotations

import enum
import time
from dataclasses import dataclass, field
from typing import Any


class UserRole(str, enum.Enum):
    viewer = "viewer"
    operator = "operator"
    admin = "admin"


_ROLE_HIERARCHY: dict[UserRole, int] = {
    UserRole.viewer: 0,
    UserRole.operator: 1,
    UserRole.admin: 2,
}


def role_meets_minimum(role: UserRole, minimum: UserRole) -> bool:
    return _ROLE_HIERARCHY.get(role, -1) >= _ROLE_HIERARCHY.get(minimum, 999)


@dataclass(frozen=True)
class SessionData:
    user_id: str
    role: UserRole
    csrf_token: str
    created_at: float = field(default_factory=time.time)
    auth_version: int = 0

    def to_dict(self) -> dict[str, Any]:
        return {
            "user_id": self.user_id,
            "role": self.role.value,
            "csrf_token": self.csrf_token,
            "created_at": self.created_at,
            **({"auth_version": self.auth_version} if self.auth_version else {}),
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> SessionData:
        auth_version = data.get("auth_version", 0)
        if type(auth_version) is not int or auth_version < 0:
            raise ValueError("Invalid session credential version")
        return cls(
            user_id=str(data["user_id"]),
            role=UserRole(str(data["role"])),
            csrf_token=str(data["csrf_token"]),
            created_at=float(data.get("created_at", 0)),
            auth_version=auth_version,
        )
