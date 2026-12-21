from datetime import time

# Teaching slots printed on the 6CE1/6CE2 CHARUSAT PDFs.
TEACHING_SLOTS = (
    (time(9, 10), time(10, 10), "1"),
    (time(10, 10), time(11, 10), "2"),
    (time(11, 10), time(12, 10), "3"),
    (time(12, 10), time(13, 10), "4"),
    (time(13, 10), time(14, 10), "5"),
    (time(14, 20), time(15, 20), "6"),
    (time(15, 20), time(16, 20), "7"),
)

SHORT_BREAK = (time(14, 10), time(14, 20), "Short Break")

# Lab blocks that occupy consecutive teaching columns on the PDFs.
LAB_SPANS = {
    (time(9, 10), time(12, 10)),
    (time(12, 10), time(14, 10)),
    (time(14, 20), time(16, 20)),
}

DISPLAY_COLUMNS = (
    {"key": "s1", "label": "9:10 AM – 10:10 AM", "starts_at": "09:10", "ends_at": "10:10", "kind": "slot", "slot": "1"},
    {"key": "s2", "label": "10:10 AM – 11:10 AM", "starts_at": "10:10", "ends_at": "11:10", "kind": "slot", "slot": "2"},
    {"key": "s3", "label": "11:10 AM – 12:10 PM", "starts_at": "11:10", "ends_at": "12:10", "kind": "slot", "slot": "3"},
    {"key": "lunch", "label": "Lunch Break", "starts_at": "12:10", "ends_at": "13:10", "kind": "break"},
    {"key": "s4", "label": "12:10 PM – 01:10 PM", "starts_at": "12:10", "ends_at": "13:10", "kind": "slot", "slot": "4"},
    {"key": "s5", "label": "01:10 PM – 02:10 PM", "starts_at": "13:10", "ends_at": "14:10", "kind": "slot", "slot": "5"},
    {"key": "short", "label": "Short Break", "starts_at": "14:10", "ends_at": "14:20", "kind": "break"},
    {"key": "s6", "label": "02:20 PM – 03:20 PM", "starts_at": "14:20", "ends_at": "15:20", "kind": "slot", "slot": "6"},
    {"key": "s7", "label": "03:20 PM – 04:20 PM", "starts_at": "15:20", "ends_at": "16:20", "kind": "slot", "slot": "7"},
)


def slot_catalog():
    return {
        "slots": [
            {"starts_at": start.strftime("%H:%M"), "ends_at": end.strftime("%H:%M"), "slot": label, "assignable": True}
            for start, end, label in TEACHING_SLOTS
        ],
        "breaks": [
            {"starts_at": "12:10", "ends_at": "13:10", "label": "Lunch Break", "assignable": False},
            {"starts_at": "14:10", "ends_at": "14:20", "label": "Short Break", "assignable": False},
        ],
        "lab_spans": [
            {"starts_at": start.strftime("%H:%M"), "ends_at": end.strftime("%H:%M")}
            for start, end in sorted(LAB_SPANS)
        ],
        "display_columns": list(DISPLAY_COLUMNS),
        "notes": [
            "Lunch and short breaks are shown on the timetable grid and are not lecture assignments.",
            "The uploaded PDFs schedule afternoon lectures from 12:10 PM and place Friday laboratory sessions in the 12:10-02:10 PM columns.",
        ],
    }


def is_valid_teaching_range(starts_at: time, ends_at: time, lecture_type: str) -> bool:
    if ends_at <= starts_at:
        return False
    if (starts_at, ends_at) in {(start, end) for start, end, _ in TEACHING_SLOTS}:
        return True
    if (starts_at, ends_at) in LAB_SPANS and lecture_type in {"practical", "laboratory", "other"}:
        return True
    return False


def overlaps_short_break(starts_at: time, ends_at: time) -> bool:
    short_start, short_end, _ = SHORT_BREAK
    return starts_at < short_end and ends_at > short_start
