from flask import Flask, render_template, request, jsonify, Response
from flask_cors import CORS
from ultralytics import YOLO
import cv2
import numpy as np
from PIL import Image
import io
import base64
import os
import json
from datetime import datetime
import threading

app = Flask(__name__)
CORS(app)

app.config['UPLOAD_FOLDER'] = 'static/uploads'
app.config['HISTORY_FOLDER'] = 'static/history'
app.config['HISTORY_FILE'] = 'history.json'
app.config['MAX_CONTENT_LENGTH'] = 16 * 1024 * 1024

os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)
os.makedirs(app.config['HISTORY_FOLDER'], exist_ok=True)

model = YOLO('yolov8n.pt')

latest_detections = []
latest_detections_lock = threading.Lock()

class_mapping = {
    'bird': 'Mushroom_Type_A',
    'cat': 'Mushroom_Type_B',
    'dog': 'Mushroom_Type_C',
    'horse': 'Mushroom_Type_D',
    'sheep': 'Mushroom_Type_E',
    'cow': 'Mushroom_Type_F',
    'elephant': 'Mushroom_Type_G',
    'bear': 'Mushroom_Type_H',
    'zebra': 'Mushroom_Type_I',
    'giraffe': 'Mushroom_Type_J'
}

def get_history():
    if os.path.exists(app.config['HISTORY_FILE']):
        with open(app.config['HISTORY_FILE'], 'r', encoding='utf-8') as f:
            return json.load(f)
    return []

def save_history(history):
    with open(app.config['HISTORY_FILE'], 'w', encoding='utf-8') as f:
        json.dump(history, f, ensure_ascii=False, indent=2)

def add_to_history(image_path, detections, detection_type):
    history = get_history()
    timestamp = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    history_item = {
        'id': len(history) + 1,
        'timestamp': timestamp,
        'image_path': image_path,
        'detections': detections,
        'type': detection_type
    }
    history.insert(0, history_item)
    if len(history) > 50:
        history = history[:50]
    save_history(history)
    return history_item

def map_class_to_mushroom(class_name):
    return class_mapping.get(class_name, f'Mushroom_{class_name}')

def process_image(image):
    results = model(image, verbose=False)
    detections = []
    
    for result in results:
        boxes = result.boxes
        if boxes is not None:
            for box in boxes:
                x1, y1, x2, y2 = box.xyxy[0].tolist()
                confidence = float(box.conf[0])
                class_id = int(box.cls[0])
                class_name = result.names[class_id]
                
                mushroom_class = map_class_to_mushroom(class_name)
                
                detections.append({
                    'bbox': [x1, y1, x2, y2],
                    'class_name': mushroom_class,
                    'confidence': confidence,
                    'width': x2 - x1,
                    'height': y2 - y1
                })
    
    return detections

def draw_detections(image, detections):
    img = image.copy()
    for det in detections:
        x1, y1, x2, y2 = [int(c) for c in det['bbox']]
        class_name = det['class_name']
        confidence = det['confidence']
        
        color = (0, 255, 0)
        cv2.rectangle(img, (x1, y1), (x2, y2), color, 2)
        
        label = f'{class_name} {confidence:.2f}'
        label_size, baseline = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.6, 1)
        cv2.rectangle(img, (x1, y1 - label_size[1] - 10), 
                     (x1 + label_size[0], y1), color, -1)
        cv2.putText(img, label, (x1, y1 - 5), 
                   cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 0, 0), 1)
    
    return img

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/upload', methods=['POST'])
def upload_image():
    try:
        if 'image' not in request.files:
            return jsonify({'error': 'No image uploaded'}), 400
        
        file = request.files['image']
        if file.filename == '':
            return jsonify({'error': 'No image selected'}), 400
        
        if file:
            image_data = file.read()
            nparr = np.frombuffer(image_data, np.uint8)
            img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
            
            if img is None:
                return jsonify({'error': 'Invalid image format'}), 400
            
            detections = process_image(img)
            img_with_detections = draw_detections(img, detections)
            
            timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
            filename = f'detection_{timestamp}.jpg'
            filepath = os.path.join(app.config['UPLOAD_FOLDER'], filename)
            cv2.imwrite(filepath, img_with_detections)
            
            history_item = add_to_history(
                f'/static/uploads/{filename}',
                detections,
                'image'
            )
            
            _, buffer = cv2.imencode('.jpg', img_with_detections)
            img_base64 = base64.b64encode(buffer).decode('utf-8')
            
            return jsonify({
                'success': True,
                'detections': detections,
                'image_base64': f'data:image/jpeg;base64,{img_base64}',
                'history_item': history_item
            })
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    
    return jsonify({'error': 'Unknown error'}), 500

def generate_frames():
    global latest_detections
    
    cap = cv2.VideoCapture(0)
    
    if not cap.isOpened():
        yield (b'--frame\r\n'
               b'Content-Type: image/jpeg\r\n\r\n' + b'' + b'\r\n')
        return
    
    while True:
        success, frame = cap.read()
        if not success:
            break
        
        detections = process_image(frame)
        
        with latest_detections_lock:
            latest_detections = detections.copy()
        
        frame = draw_detections(frame, detections)
        
        ret, buffer = cv2.imencode('.jpg', frame)
        if not ret:
            continue
        
        frame_bytes = buffer.tobytes()
        yield (b'--frame\r\n'
               b'Content-Type: image/jpeg\r\n\r\n' + frame_bytes + b'\r\n')
    
    cap.release()

@app.route('/video_feed')
def video_feed():
    return Response(generate_frames(),
                   mimetype='multipart/x-mixed-replace; boundary=frame')

@app.route('/camera_detection_status')
def camera_detection_status():
    global latest_detections
    
    with latest_detections_lock:
        current_detections = latest_detections.copy()
    
    return jsonify({
        'success': True,
        'detections': current_detections,
        'count': len(current_detections),
        'timestamp': datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    })

@app.route('/camera_capture', methods=['POST'])
def camera_capture():
    try:
        data = request.get_json()
        if not data or 'image' not in data:
            return jsonify({'error': 'No image data'}), 400
        
        image_data = data['image']
        save_to_history = data.get('saveToHistory', False)
        
        if image_data.startswith('data:image'):
            image_data = image_data.split(',')[1]
        
        image_bytes = base64.b64decode(image_data)
        nparr = np.frombuffer(image_bytes, np.uint8)
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        
        if img is None:
            return jsonify({'error': 'Invalid image format'}), 400
        
        detections = process_image(img)
        img_with_detections = draw_detections(img, detections)
        
        history_item = None
        
        if save_to_history:
            timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
            filename = f'camera_capture_{timestamp}.jpg'
            filepath = os.path.join(app.config['UPLOAD_FOLDER'], filename)
            cv2.imwrite(filepath, img_with_detections)
            
            history_item = add_to_history(
                f'/static/uploads/{filename}',
                detections,
                'camera'
            )
        
        _, buffer = cv2.imencode('.jpg', img_with_detections)
        img_base64 = base64.b64encode(buffer).decode('utf-8')
        
        response_data = {
            'success': True,
            'detections': detections,
            'image_base64': f'data:image/jpeg;base64,{img_base64}',
            'count': len(detections)
        }
        
        if history_item:
            response_data['history_item'] = history_item
        
        return jsonify(response_data)
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/history', methods=['GET'])
def get_history_list():
    history = get_history()
    return jsonify({'success': True, 'history': history})

@app.route('/history/<int:item_id>', methods=['GET'])
def get_history_item(item_id):
    history = get_history()
    item = next((h for h in history if h['id'] == item_id), None)
    if item:
        return jsonify({'success': True, 'item': item})
    return jsonify({'error': 'Item not found'}), 404

@app.route('/history/clear', methods=['POST'])
def clear_history():
    save_history([])
    return jsonify({'success': True, 'message': 'History cleared'})

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)
