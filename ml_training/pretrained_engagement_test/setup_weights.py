"""Download the pinned public checkpoint into the ignored local cache."""
import hashlib
import tempfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
WEIGHTS = ROOT / "cache" / "best_baseline.pth"
REVISION = "799ef39c2267095e2eee91be61c420e67fe4236d"
URL = f"https://huggingface.co/ummanmm/classroom-engagement-mobilenet/resolve/{REVISION}/best_baseline.pth"
SHA256 = "3f3cae35eb1f0e601ac57cb661e370a99db2c1342300296b77704d7c073abea6"


def verify(path):
    if not path.is_file():
        raise FileNotFoundError("Checkpoint missing. Run setup_weights.py first.")
    if hashlib.sha256(path.read_bytes()).hexdigest() != SHA256:
        raise ValueError("Checkpoint checksum mismatch")


def main():
    if WEIGHTS.exists():
        verify(WEIGHTS)
        print("Checkpoint verified")
        return
    WEIGHTS.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=WEIGHTS.parent, delete=False) as temp:
        path = Path(temp.name)
        try:
            with urllib.request.urlopen(URL, timeout=60) as response:
                while chunk := response.read(1024 * 1024):
                    temp.write(chunk)
        except BaseException:
            temp.close()
            path.unlink(missing_ok=True)
            raise
    try:
        verify(path)
        path.replace(WEIGHTS)
    finally:
        path.unlink(missing_ok=True)
    print("Checkpoint downloaded and verified")


if __name__ == "__main__":
    main()
