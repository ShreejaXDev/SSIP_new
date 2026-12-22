"""Local annotations of lesson format. Does not collect identities or biometric features."""
import argparse
import csv
from collections import defaultdict
from pathlib import Path

LABELS = ("presentation", "discussion", "independent_work", "group_work", "other", "uncertain")
SESSIONS = ("session", "split", "authorized")
REVIEWS = ("session", "start_seconds", "end_seconds", "reviewer", "label", "quality")
EXPORT = ("session", "split", "start_seconds", "end_seconds", "label", "review_count", "status")


def read(path, fields):
    with path.open(newline="", encoding="utf-8-sig") as source:
        reader = csv.DictReader(source)
        if reader.fieldnames != list(fields):
            raise ValueError(f"Unexpected columns in {path.name}")
        rows = list(reader)
    if any(None in row or any(not value or not value.strip() for value in row.values()) for row in rows):
        raise ValueError(f"Incomplete row in {path.name}")
    return rows


def initialize(folder):
    folder.mkdir(parents=True, exist_ok=True)
    for name, fields in (("sessions.csv", SESSIONS), ("reviews.csv", REVIEWS)):
        with (folder / name).open("x", newline="", encoding="utf8") as output:
            csv.writer(output).writerow(fields)


def load(folder):
    sessions = {}
    for row in read(folder / "sessions.csv", SESSIONS):
        if row["session"] in sessions or row["split"] not in ("train", "validation", "test") or row["authorized"] != "yes":
            raise ValueError("Duplicate session, invalid split or missing authorization")
        sessions[row["session"]] = row["split"]
    reviews = read(folder / "reviews.csv", REVIEWS)
    seen = set()
    for row in reviews:
        start, end = int(row["start_seconds"]), int(row["end_seconds"])
        key = row["session"], start, row["reviewer"]
        if (row["session"] not in sessions or start < 0 or end - start not in (10, 15)
                or start % 15 != 0 or row["label"] not in LABELS
                or row["quality"] not in ("good", "limited", "unusable") or key in seen):
            raise ValueError("Invalid or duplicate review")
        seen.add(key)
    return sessions, reviews


def register(folder, session, split, authorized):
    sessions, _ = load(folder)
    if not authorized or not session.strip() or session in sessions or split not in ("train", "validation", "test"):
        raise ValueError("A unique authorized session and valid split are required")
    with (folder / "sessions.csv").open("a", newline="", encoding="utf8") as output:
        csv.writer(output).writerow((session, split, "yes"))


def annotate(folder, session, start, end, reviewer, label, quality):
    sessions, reviews = load(folder)
    if (session not in sessions or start < 0 or start % 15 or end - start not in (10, 15)
            or not reviewer.strip() or label not in LABELS or quality not in ("good", "limited", "unusable")
            or any(r["session"] == session and int(r["start_seconds"]) == start and r["reviewer"] == reviewer for r in reviews)):
        raise ValueError("Invalid or duplicate review")
    with (folder / "reviews.csv").open("a", newline="", encoding="utf8") as output:
        csv.writer(output).writerow((session, start, end, reviewer, label, quality))


def export(folder, destination):
    sessions, reviews = load(folder)
    grouped = defaultdict(list)
    for row in reviews:
        grouped[row["session"], int(row["start_seconds"]), int(row["end_seconds"])].append(row)
    with destination.open("x", newline="", encoding="utf8") as output:
        writer = csv.writer(output)
        writer.writerow(EXPORT)
        for (session, start, end), rows in sorted(grouped.items()):
            labels = {r["label"] for r in rows}
            usable = all(r["quality"] == "good" for r in rows)
            status = "pending" if len(rows) < 2 else "review_required" if len(labels) != 1 else "agreed" if usable else "limited"
            label = next(iter(labels)) if status == "agreed" else "uncertain"
            writer.writerow((session, sessions[session], start, end, label, len(rows), status))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("init")
    session = commands.add_parser("register")
    session.add_argument("session")
    session.add_argument("split", choices=("train", "validation", "test"))
    session.add_argument("--authorized", action="store_true", required=True)
    review = commands.add_parser("annotate")
    review.add_argument("session")
    review.add_argument("start", type=int)
    review.add_argument("end", type=int)
    review.add_argument("reviewer", help="Reviewer pseudonym")
    review.add_argument("label", choices=LABELS)
    review.add_argument("quality", choices=("good", "limited", "unusable"))
    out = commands.add_parser("export")
    out.add_argument("destination", type=Path)
    args = parser.parse_args()
    try:
        if args.command == "init":
            initialize(args.folder)
        elif args.command == "register":
            register(args.folder, args.session, args.split, args.authorized)
        elif args.command == "annotate":
            annotate(args.folder, args.session, args.start, args.end, args.reviewer, args.label, args.quality)
        else:
            export(args.folder, args.destination)
    except (ValueError, OSError) as exc:
        parser.exit(1, f"{exc}\n")
