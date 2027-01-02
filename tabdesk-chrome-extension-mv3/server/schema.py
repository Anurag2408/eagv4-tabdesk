"""The plan schema sent to Gemini, and the validation every reply must pass."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class Group(_Strict):
    name: str
    color: Literal["blue", "slate", "green", "amber", "purple", "cyan"]
    tabIds: list[str] = Field(description="IDs of the tabs in this group.")

    @field_validator("name", "tabIds")
    @classmethod
    def not_empty(cls, v):
        if not (v.strip() if isinstance(v, str) else v):
            raise ValueError("must not be empty")
        return v


class Plan(_Strict):
    summary: str = Field(description="One or two sentences describing the plan.")
    groups: list[Group]
    closeCandidateIds: list[str] = Field(description="Duplicate tabs to close.")
    suspendCandidateIds: list[str] = Field(description="Stale tabs to suspend.")
    readTomorrowIds: list[str] = Field(description="Tabs to save for reading tomorrow.")

    @field_validator("summary")
    @classmethod
    def not_empty(cls, v):
        if not v.strip():
            raise ValueError("must not be empty")
        return v


def gemini_schema() -> dict:
    """Plan's JSON Schema with the one $ref written out, so it needs no $defs support."""
    schema = Plan.model_json_schema()
    schema["properties"]["groups"]["items"] = schema.pop("$defs")["Group"]
    return schema


def _conflicts(plan: Plan, tab_ids: set[str]) -> list[str]:
    """Rules that JSON Schema cannot express."""
    errors = []
    lists = {k: getattr(plan, k) for k in ("closeCandidateIds", "suspendCandidateIds", "readTomorrowIds")}
    named = {f"groups.{i}.tabIds": g.tabIds for i, g in enumerate(plan.groups)} | lists
    for path, ids in named.items():
        for tab_id in dict.fromkeys(ids):
            if tab_id not in tab_ids:
                errors.append(f'{path}: tab ID "{tab_id}" is not in the input')
            if ids.count(tab_id) > 1:
                errors.append(f'{path}: tab ID "{tab_id}" is listed more than once')
    group_of: dict[str, int] = {}
    for i, g in enumerate(plan.groups):
        for tab_id in set(g.tabIds):
            if group_of.setdefault(tab_id, i) != i:
                errors.append(f'groups.{i}.tabIds: tab "{tab_id}" is already in groups.{group_of[tab_id]}')
    for other in ("suspendCandidateIds", "readTomorrowIds"):
        for tab_id in sorted(set(plan.closeCandidateIds) & set(lists[other])):
            errors.append(f'tab "{tab_id}" is in both closeCandidateIds and {other}')
    return errors


def validate_plan(text: str, tab_ids: list[str]) -> tuple[Plan | None, list[str]]:
    """Return (plan, []) or (None, errors)."""
    try:
        plan = Plan.model_validate_json(text)
    except ValidationError as exc:
        return None, [
            ": ".join(filter(None, [".".join(map(str, e["loc"])), e["msg"]])) for e in exc.errors()
        ]
    errors = _conflicts(plan, set(tab_ids))
    return (None, errors) if errors else (plan, [])
