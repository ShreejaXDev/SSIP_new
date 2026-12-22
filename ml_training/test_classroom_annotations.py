import csv

import pytest

from classroom_annotations import annotate, export, initialize, load, register


def test_reviews_require_authorization_and_flag_disagreement(tmp_path):
    folder = tmp_path / "private"
    initialize(folder)
    with pytest.raises(ValueError):
        register(folder, "session-a", "train", False)
    register(folder, "session-a", "train", True)
    with pytest.raises(ValueError):
        register(folder, "session-a", "test", True)
    annotate(folder, "session-a", 0, 15, "reviewer-a", "presentation", "good")
    with pytest.raises(ValueError):
        annotate(folder, "session-a", 0, 15, "reviewer-a", "discussion", "good")
    annotate(folder, "session-a", 0, 15, "reviewer-b", "discussion", "good")
    output = tmp_path / "export.csv"
    export(folder, output)
    with output.open(newline="", encoding="utf8") as source:
        row = next(csv.DictReader(source))
    assert row["status"] == "review_required" and row["label"] == "uncertain"
    assert len(load(folder)[1]) == 2
    with pytest.raises(FileExistsError):
        export(folder, output)
