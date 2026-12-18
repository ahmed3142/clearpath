"""A word and its place on the page image, in pixels."""

from collections.abc import Iterable
from dataclasses import dataclass, replace

# A gap wider than this part of the letter height starts a new word.
LETTER_GAP = 0.25


@dataclass(frozen=True, slots=True)
class Word:
    text: str
    x: float
    y: float
    w: float
    h: float

    @property
    def right(self) -> float:
        return self.x + self.w

    @property
    def bottom(self) -> float:
        return self.y + self.h

    @property
    def middle(self) -> float:
        return self.x + self.w / 2

    @property
    def centre(self) -> float:
        return self.y + self.h / 2

    def scaled(self, scale: float) -> "Word":
        return Word(self.text, self.x * scale, self.y * scale, self.w * scale, self.h * scale)

    def runs_into(self, letter: "Word") -> bool:
        """The letter carries on this word: same line, next to it."""
        height = max(self.h, letter.h)
        same_line = abs(self.centre - letter.centre) < height / 2
        return same_line and -height < letter.x - self.right < height * LETTER_GAP

    def joined(self, letter: "Word") -> "Word":
        box = around([self, letter])
        return replace(box, text=self.text + letter.text)


def around(words: Iterable[Word]) -> Word:
    """One box around all the words, with their text in the order given."""
    words = list(words)
    x = min(word.x for word in words)
    y = min(word.y for word in words)
    right = max(word.right for word in words)
    bottom = max(word.bottom for word in words)
    return Word(" ".join(word.text for word in words), x, y, right - x, bottom - y)
