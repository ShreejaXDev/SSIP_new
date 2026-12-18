from pathlib import Path
from urllib.request import urlretrieve
from hashlib import sha256

ROOT = Path(__file__).resolve().parent
WEIGHTS = ROOT / 'weights'
ZOO = 'https://media.githubusercontent.com/media/opencv/opencv_zoo/main/models/'
URLS = {
    'yunet.onnx': ZOO + 'face_detection_yunet/face_detection_yunet_2023mar.onnx',
    'sface.onnx': ZOO + 'face_recognition_sface/face_recognition_sface_2021dec.onnx',
    'face.task': 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
    'yolo11n-pose.pt': 'https://github.com/ultralytics/assets/releases/download/v8.3.0/yolo11n-pose.pt',
}

HASHES = {
    'yunet.onnx': '8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4',
    'sface.onnx': '0ba9fbfa01b5270c96627c4ef784da859931e02f04419c829e83484087c34e79',
    'face.task': '64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff',
    'yolo11n-pose.pt': '869e83fcdffdc7371fa4e34cd8e51c838cc729571d1635e5141e3075e9319dc0',
}

if __name__ == '__main__':
    WEIGHTS.mkdir(exist_ok=True)
    for name, url in URLS.items():
        path = WEIGHTS / name
        if not path.exists():
            temp = path.with_suffix('.partial')
            urlretrieve(url, temp)
            if sha256(temp.read_bytes()).hexdigest() != HASHES[name]:
                raise ValueError(name)
            temp.replace(path)
        if sha256(path.read_bytes()).hexdigest() != HASHES[name]:
            raise ValueError(name)
        print(name, sha256(path.read_bytes()).hexdigest(), flush=True)
