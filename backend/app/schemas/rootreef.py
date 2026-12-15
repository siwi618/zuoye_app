"""词根礁 (migration 0046): 催更 on the books still being written."""

from typing import Literal

from pydantic import BaseModel

# The bookcase's books that are still being written (ids from public/games/rootreef/shelf.js).
# When one goes live, take it out here: its count stays in the table, but it can't be urged.
WantableBook = Literal["match", "swans", "piper", "emperor", "beanstalk", "duckling", "pea", "hood"]


class WantState(BaseModel):
    counts: dict[str, int]  # book id -> how many are waiting; books nobody urged are left out
    mine: list[str]  # the books the caller urged
