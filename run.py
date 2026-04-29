import os
import sys

def check_dependencies():
    missing_packages = []
    
    try:
        from flask import Flask
        print('Flask: OK')
    except ImportError:
        missing_packages.append('Flask')
        print('Flask: MISSING')
    
    try:
        from flask_cors import CORS
        print('Flask-CORS: OK')
    except ImportError:
        missing_packages.append('Flask-CORS')
        print('Flask-CORS: MISSING')
    
    try:
        from ultralytics import YOLO
        print('ultralytics (YOLOv8): OK')
    except ImportError:
        missing_packages.append('ultralytics')
        print('ultralytics (YOLOv8): MISSING')
    
    try:
        import cv2
        print('OpenCV: OK')
    except ImportError:
        missing_packages.append('opencv-python')
        print('OpenCV: MISSING')
    
    try:
        from PIL import Image
        print('Pillow: OK')
    except ImportError:
        missing_packages.append('Pillow')
        print('Pillow: MISSING')
    
    try:
        import numpy as np
        print('NumPy: OK')
    except ImportError:
        missing_packages.append('numpy')
        print('NumPy: MISSING')
    
    return missing_packages

def main():
    print('=' * 50)
    print('蘑菇真菌检测识别系统 - 启动检查')
    print('=' * 50)
    print()
    
    print('检查依赖包...')
    missing = check_dependencies()
    
    if missing:
        print()
        print('!' * 50)
        print('以下依赖包缺失，请先安装:')
        for pkg in missing:
            print(f'  - {pkg}')
        print()
        print('安装命令:')
        print('  pip install -r requirements.txt')
        print('!' * 50)
        sys.exit(1)
    
    print()
    print('所有依赖包已安装！')
    print()
    print('启动Flask服务器...')
    print('访问地址: http://localhost:5000')
    print('按 Ctrl+C 停止服务器')
    print()
    print('=' * 50)
    print()
    
    from app import app
    app.run(debug=True, host='0.0.0.0', port=5000)

if __name__ == '__main__':
    main()
