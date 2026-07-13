"""Text operations supported by the worker."""

from collections.abc import Callable


def uppercase(text: str) -> str:
    return text.upper()


def lowercase(text: str) -> str:
    return text.lower()


def reverse(text: str) -> str:
    return text[::-1]


def wordcount(text: str) -> str:
    return str(len(text.split()))


OPERATIONS: dict[str, Callable[[str], str]] = {
    "uppercase": uppercase,
    "lowercase": lowercase,
    "reverse": reverse,
    "wordcount": wordcount,
}
