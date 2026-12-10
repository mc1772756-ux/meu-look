"""Pose (33 pontos) + segmentação por classes (fundo, cabelo, pele, rosto, roupa, outros)."""
import sys, json, numpy as np, cv2, mediapipe as mp
from mediapipe.tasks import python as mpt
from mediapipe.tasks.python import vision

import os; D = os.environ.get('VTO_DIR', '/tmp/vto').rstrip('/') + '/'
for a in sys.argv[1:]:
    if '=' not in a: sys.exit(f'argumento inválido: {a} (use nome=foto.jpg)')
FOTOS = dict(a.split('=', 1) for a in sys.argv[1:])
if not FOTOS: sys.exit('uso: python3 analisar.py nome=foto.jpg [nome2=foto2.jpg ...]')

pose = vision.PoseLandmarker.create_from_options(vision.PoseLandmarkerOptions(
    base_options=mpt.BaseOptions(model_asset_path=D + 'modelos/pose.task'), output_segmentation_masks=True))
seg = vision.ImageSegmenter.create_from_options(vision.ImageSegmenterOptions(
    base_options=mpt.BaseOptions(model_asset_path=D + 'modelos/seg.tflite'), output_category_mask=True))

CORES = np.array([[0,0,0],[40,40,160],[120,180,250],[60,120,230],[80,200,80],[200,80,200]], np.uint8)
for nome, f in FOTOS.items():
    bgr = cv2.imread(f)
    # aumenta a resolução para os modelos (fotos pequenas)
    esc = 1024 / max(bgr.shape[:2])
    bgr = cv2.resize(bgr, None, fx=esc, fy=esc, interpolation=cv2.INTER_CUBIC)
    # 1ª passada: acha a pessoa/roupa e recorta se estiver pequena na foto
    im0 = mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB))
    c0 = np.squeeze(seg.segment(im0).category_mask.numpy_view())
    ys, xs = np.where(c0 > 0)
    if len(ys):
        y0, y1 = np.percentile(ys, [0.5, 99.5]).astype(int); x0, x1 = np.percentile(xs, [0.5, 99.5]).astype(int)
        hh = y1 - y0
        if hh < 0.8 * bgr.shape[0]:
            m = int(0.08 * hh); y0 = max(0, y0 - m); y1 = min(bgr.shape[0], y1 + m)
            cx = (x0 + x1) // 2; meia_w = max((x1 - x0) // 2 + m, int(0.32 * (y1 - y0)))
            x0 = max(0, cx - meia_w); x1 = min(bgr.shape[1], cx + meia_w)
            bgr = bgr[y0:y1, x0:x1]
            esc = 1024 / max(bgr.shape[:2])
            bgr = cv2.resize(bgr, None, fx=esc, fy=esc, interpolation=cv2.INTER_LANCZOS4)
            print(nome, 'recortado', (x0, y0, x1, y1))
    cv2.imwrite(D + f'{nome}.png', bgr)
    img = mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB))
    r = pose.detect(img)
    h, w = bgr.shape[:2]
    if not r.pose_landmarks:
        print(nome, 'SEM POSE'); pts = []
    else:
        pts = [[l.x * w, l.y * h, l.visibility] for l in r.pose_landmarks[0]]
    json.dump(pts, open(D + f'{nome}_pose.json', 'w'))
    cls = np.squeeze(seg.segment(img).category_mask.numpy_view()).astype(np.uint8)
    np.save(D + f'{nome}_cls.npy', cls)
    if r.segmentation_masks: np.save(D + f'{nome}_pessoa.npy', (np.squeeze(r.segmentation_masks[0].numpy_view()) * 255).astype(np.uint8))
    vis = (0.5 * bgr + 0.5 * CORES[cls]).astype(np.uint8)
    for i, (x, y, v) in enumerate(pts):
        if i in (11,12,13,14,15,16,23,24,25,26,27,28):
            cv2.circle(vis, (int(x), int(y)), 6, (0, 0, 255), -1)
            cv2.putText(vis, str(i), (int(x)+6, int(y)), 0, 0.5, (255,255,255), 1)
    cv2.imwrite(D + f'{nome}_analise.png', vis)
    print(nome, (w, h), 'classes:', np.bincount(cls.ravel(), minlength=6))
