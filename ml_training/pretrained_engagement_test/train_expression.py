"""Train a 7-class facial expression MobileNetV2 classifier on the public FER-2013 dataset."""
import io
import json
import pickle
import random
import time
from collections import Counter
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
from PIL import Image
from torch.utils.data import DataLoader, Dataset
from torchvision import models, transforms

EXPRESSION_LABELS = ("angry", "disgust", "fear", "happy", "neutral", "sad", "surprise")
ROOT = Path(__file__).resolve().parent
DATA_PATH = ROOT.parent / "private" / "datasets" / "fer2013" / "train.pt"
OUT_WEIGHTS = ROOT / "cache" / "expression_mobilenetv2.pth"
OUT_METRICS = ROOT / "cache" / "expression_metrics.json"


class FerDataset(Dataset):
    def __init__(self, items, transform):
        self.items = items
        self.transform = transform

    def __len__(self):
        return len(self.items)

    def __getitem__(self, idx):
        ex = self.items[idx]
        img = Image.open(io.BytesIO(ex["img_bytes"])).convert("RGB")
        label = EXPRESSION_LABELS.index(ex["labels"])
        return self.transform(img), label


def stratified_split(data, seed=42):
    rng = random.Random(seed)
    by_label = {lbl: [] for lbl in EXPRESSION_LABELS}
    for ex in data:
        if ex["labels"] in by_label:
            by_label[ex["labels"]].append(ex)
    train_items, val_items, test_items = [], [], []
    for lbl, rows in by_label.items():
        rng.shuffle(rows)
        n = len(rows)
        n_val = max(1, int(0.1 * n))
        n_test = max(1, int(0.1 * n))
        val_items.extend(rows[:n_val])
        test_items.extend(rows[n_val : n_val + n_test])
        train_items.extend(rows[n_val + n_test :])
    rng.shuffle(train_items)
    return train_items, val_items, test_items


def evaluate_model(model, loader, device):
    model.eval()
    correct = 0
    total = 0
    tp = [0] * len(EXPRESSION_LABELS)
    fp = [0] * len(EXPRESSION_LABELS)
    fn = [0] * len(EXPRESSION_LABELS)
    with torch.inference_mode():
        for x, y in loader:
            x, y = x.to(device), y.to(device)
            preds = model(x).argmax(dim=1)
            correct += (preds == y).sum().item()
            total += y.size(0)
            for c in range(len(EXPRESSION_LABELS)):
                tp[c] += ((preds == c) & (y == c)).sum().item()
                fp[c] += ((preds == c) & (y != c)).sum().item()
                fn[c] += ((preds != c) & (y == c)).sum().item()
    f1s = []
    per_class = {}
    for c, name in enumerate(EXPRESSION_LABELS):
        prec = tp[c] / (tp[c] + fp[c]) if (tp[c] + fp[c]) else 0.0
        rec = tp[c] / (tp[c] + fn[c]) if (tp[c] + fn[c]) else 0.0
        f1 = 2 * prec * rec / (prec + rec) if (prec + rec) else 0.0
        f1s.append(f1)
        per_class[name] = {"precision": round(prec, 4), "recall": round(rec, 4), "f1": round(f1, 4)}
    return {
        "accuracy": round(correct / total, 4) if total else 0.0,
        "macro_f1": round(sum(f1s) / len(f1s), 4),
        "samples": total,
        "per_class": per_class,
    }


def main():
    if not DATA_PATH.is_file():
        raise FileNotFoundError(f"Missing dataset at {DATA_PATH}")
    device = "cuda" if torch.cuda.is_available() else "cpu"
    print(f"Training expression MobileNetV2 on {device}...", flush=True)

    raw = pickle.loads(DATA_PATH.read_bytes())
    train_items, val_items, test_items = stratified_split(raw)
    print(f"Split sizes: train={len(train_items)}, val={len(val_items)}, test={len(test_items)}", flush=True)

    train_tf = transforms.Compose([
        transforms.Resize((112, 112)),
        transforms.RandomHorizontalFlip(),
        transforms.RandomRotation(10),
        transforms.ColorJitter(brightness=0.2, contrast=0.2),
        transforms.ToTensor(),
        transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
    ])
    eval_tf = transforms.Compose([
        transforms.Resize((112, 112)),
        transforms.ToTensor(),
        transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
    ])

    train_loader = DataLoader(FerDataset(train_items, train_tf), batch_size=128, shuffle=True, num_workers=0)
    val_loader = DataLoader(FerDataset(val_items, eval_tf), batch_size=256, shuffle=False, num_workers=0)
    test_loader = DataLoader(FerDataset(test_items, eval_tf), batch_size=256, shuffle=False, num_workers=0)

    counts = Counter(ex["labels"] for ex in train_items)
    total_train = sum(counts.values())
    weights = torch.tensor([total_train / (len(EXPRESSION_LABELS) * counts[lbl]) for lbl in EXPRESSION_LABELS], dtype=torch.float32, device=device)
    weights = weights / weights.mean()

    model = models.mobilenet_v2(weights=models.MobileNet_V2_Weights.DEFAULT)
    model.classifier[1] = nn.Linear(1280, len(EXPRESSION_LABELS))
    model = model.to(device)

    criterion = nn.CrossEntropyLoss(weight=weights)
    optimizer = torch.optim.AdamW(model.parameters(), lr=5e-4, weight_decay=1e-4)
    epochs = 12
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=epochs)

    best_val_acc = -1.0
    OUT_WEIGHTS.parent.mkdir(parents=True, exist_ok=True)
    t0 = time.perf_counter()

    for epoch in range(1, epochs + 1):
        model.train()
        running_loss = 0.0
        for x, y in train_loader:
            x, y = x.to(device), y.to(device)
            optimizer.zero_grad()
            loss = criterion(model(x), y)
            loss.backward()
            optimizer.step()
            running_loss += loss.item() * y.size(0)
        scheduler.step()
        val_stats = evaluate_model(model, val_loader, device)
        train_loss = running_loss / len(train_items)
        print(f"Epoch {epoch:02d}/{epochs} | train_loss={train_loss:.4f} | val_acc={val_stats['accuracy']:.4f} | val_macro_f1={val_stats['macro_f1']:.4f}", flush=True)
        if val_stats["accuracy"] > best_val_acc:
            best_val_acc = val_stats["accuracy"]
            torch.save(model.state_dict(), OUT_WEIGHTS)

    model.load_state_dict(torch.load(OUT_WEIGHTS, map_location=device, weights_only=True))
    test_stats = evaluate_model(model, test_loader, device)
    elapsed = round(time.perf_counter() - t0, 1)
    summary = {
        "dataset": "Jeneral/fer2013",
        "labels": list(EXPRESSION_LABELS),
        "train_samples": len(train_items),
        "val_samples": len(val_items),
        "test_samples": len(test_items),
        "epochs": epochs,
        "training_seconds": elapsed,
        "best_val_accuracy": best_val_acc,
        "test": test_stats,
    }
    OUT_METRICS.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(f"Done in {elapsed}s | Test acc={test_stats['accuracy']:.4f}, macro_f1={test_stats['macro_f1']:.4f}", flush=True)


if __name__ == "__main__":
    main()
