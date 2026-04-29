import sys
import io

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')

print('Checking dependencies...')

try:
    from flask import Flask
    print('Flask OK')
except ImportError as e:
    print(f'Flask not installed: {e}')

try:
    from flask_cors import CORS
    print('Flask-CORS OK')
except ImportError as e:
    print(f'Flask-CORS not installed: {e}')

try:
    from ultralytics import YOLO
    print('ultralytics (YOLOv8) OK')
except ImportError as e:
    print(f'ultralytics not installed: {e}')

try:
    import cv2
    print('OpenCV OK')
except ImportError as e:
    print(f'OpenCV not installed: {e}')

try:
    from PIL import Image
    print('Pillow OK')
except ImportError as e:
    print(f'Pillow not installed: {e}')

try:
    import numpy as np
    print('NumPy OK')
except ImportError as e:
    print(f'NumPy not installed: {e}')

print('\nCheck complete!')
