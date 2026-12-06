from enum import StrEnum
import unicodedata


class LabelKind(StrEnum):
    CATEGORY = "category"
    SUBCATEGORY = "subcategory"
    JOB = "job"
    SKILL = "skill"


class LabelStatus(StrEnum):
    PROVISIONAL = "provisional"
    APPROVED = "approved"
    MERGED = "merged"
    REJECTED = "rejected"


def normalize_label(name: str) -> str:
    key = " ".join(unicodedata.normalize("NFKC", name).casefold().split())
    if not key:
        raise ValueError("Label cannot be empty")
    return key
