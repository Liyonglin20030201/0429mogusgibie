document.addEventListener('DOMContentLoaded', function() {
    initTabSwitching();
    initImageUpload();
    initCameraDetection();
    initHistoryManagement();
});

let currentImageFile = null;
let cameraInterval = null;
let mediaStream = null;
let isCameraRunning = false;
const DETECTION_INTERVAL = 200;
const STATUS_POLL_INTERVAL = 500;
let statusPollInterval = null;

function initTabSwitching() {
    const navTabs = document.querySelectorAll('.nav-tab');
    
    navTabs.forEach(tab => {
        tab.addEventListener('click', function() {
            const tabId = this.getAttribute('data-tab');
            switchTab(tabId);
        });
    });
}

function switchTab(tabId) {
    document.querySelectorAll('.nav-tab').forEach(tab => {
        tab.classList.remove('active');
    });
    document.querySelectorAll('.tab-content').forEach(content => {
        content.classList.remove('active');
    });
    
    document.querySelector(`.nav-tab[data-tab="${tabId}"]`).classList.add('active');
    document.getElementById(`${tabId}-tab`).classList.add('active');
    
    if (tabId === 'history') {
        loadHistory();
    }
}

function initImageUpload() {
    const uploadArea = document.getElementById('uploadArea');
    const imageInput = document.getElementById('imageInput');
    const uploadBtn = document.getElementById('uploadBtn');
    const clearUploadBtn = document.getElementById('clearUploadBtn');
    
    uploadBtn.addEventListener('click', function() {
        imageInput.click();
    });
    
    uploadArea.addEventListener('click', function() {
        imageInput.click();
    });
    
    imageInput.addEventListener('change', function(e) {
        if (e.target.files && e.target.files[0]) {
            handleImageFile(e.target.files[0]);
        }
    });
    
    uploadArea.addEventListener('dragover', function(e) {
        e.preventDefault();
        this.classList.add('dragover');
    });
    
    uploadArea.addEventListener('dragleave', function(e) {
        e.preventDefault();
        this.classList.remove('dragover');
    });
    
    uploadArea.addEventListener('drop', function(e) {
        e.preventDefault();
        this.classList.remove('dragover');
        
        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
            handleImageFile(e.dataTransfer.files[0]);
        }
    });
    
    clearUploadBtn.addEventListener('click', function() {
        clearUploadSection();
    });
}

function handleImageFile(file) {
    if (!file.type.startsWith('image/')) {
        showToast('请上传图片文件', 'error');
        return;
    }
    
    currentImageFile = file;
    
    const reader = new FileReader();
    reader.onload = function(e) {
        const img = new Image();
        img.onload = function() {
            drawImageOnCanvas(img);
            document.getElementById('clearUploadBtn').style.display = 'inline-block';
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
    
    uploadImageToServer(file);
}

function drawImageOnCanvas(img) {
    const canvas = document.getElementById('uploadCanvas');
    const ctx = canvas.getContext('2d');
    
    const maxWidth = 800;
    const maxHeight = 500;
    let width = img.width;
    let height = img.height;
    
    if (width > maxWidth) {
        height = (maxWidth / width) * height;
        width = maxWidth;
    }
    if (height > maxHeight) {
        width = (maxHeight / height) * width;
        height = maxHeight;
    }
    
    canvas.width = width;
    canvas.height = height;
    ctx.drawImage(img, 0, 0, width, height);
    
    canvas.dataset.originalWidth = img.width;
    canvas.dataset.originalHeight = img.height;
    canvas.dataset.scaleX = width / img.width;
    canvas.dataset.scaleY = height / img.height;
}

function uploadImageToServer(file) {
    showLoading();
    
    const formData = new FormData();
    formData.append('image', file);
    
    fetch('/upload', {
        method: 'POST',
        body: formData
    })
    .then(response => response.json())
    .then(data => {
        hideLoading();
        
        if (data.success) {
            displayDetectionResults(data);
            showToast('检测完成！', 'success');
        } else {
            showToast(data.error || '检测失败', 'error');
        }
    })
    .catch(error => {
        hideLoading();
        console.error('Error:', error);
        showToast('上传失败，请重试', 'error');
    });
}

function displayDetectionResults(data) {
    const detections = data.detections;
    const canvas = document.getElementById('uploadCanvas');
    const ctx = canvas.getContext('2d');
    
    const scaleX = parseFloat(canvas.dataset.scaleX) || 1;
    const scaleY = parseFloat(canvas.dataset.scaleY) || 1;
    
    const img = new Image();
    img.onload = function() {
        const maxWidth = 800;
        const maxHeight = 500;
        let width = img.width;
        let height = img.height;
        
        if (width > maxWidth) {
            height = (maxWidth / width) * height;
            width = maxWidth;
        }
        if (height > maxHeight) {
            width = (maxHeight / height) * width;
            height = maxHeight;
        }
        
        canvas.width = width;
        canvas.height = height;
        ctx.drawImage(img, 0, 0, width, height);
        
        drawDetectionsOnCanvas(ctx, detections, width / img.width, height / img.height);
    };
    img.src = data.image_base64;
    
    updateResultsList(detections);
}

function drawDetectionsOnCanvas(ctx, detections, scaleX, scaleY) {
    detections.forEach((det, index) => {
        const [x1, y1, x2, y2] = det.bbox;
        const class_name = det.class_name;
        const confidence = det.confidence;
        
        const sx1 = x1 * scaleX;
        const sy1 = y1 * scaleY;
        const sx2 = x2 * scaleX;
        const sy2 = y2 * scaleY;
        
        const colors = [
            '#4CAF50', '#2196F3', '#FF9800', '#9C27B0',
            '#F44336', '#00BCD4', '#E91E63', '#3F51B5'
        ];
        const color = colors[index % colors.length];
        
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.rect(sx1, sy1, sx2 - sx1, sy2 - sy1);
        ctx.stroke();
        
        const label = `${class_name} ${(confidence * 100).toFixed(1)}%`;
        ctx.font = 'bold 14px Arial';
        const textWidth = ctx.measureText(label).width;
        
        ctx.fillStyle = color;
        ctx.fillRect(sx1, sy1 - 25, textWidth + 10, 25);
        
        ctx.fillStyle = '#ffffff';
        ctx.fillText(label, sx1 + 5, sy1 - 7);
    });
}

function updateResultsList(detections) {
    const resultsList = document.getElementById('uploadResultsList');
    resultsList.innerHTML = '';
    
    if (detections.length === 0) {
        resultsList.innerHTML = '<p class="no-results">未检测到蘑菇真菌</p>';
        return;
    }
    
    detections.forEach((det, index) => {
        const item = document.createElement('div');
        item.className = 'detection-item';
        
        const width = Math.round(det.width);
        const height = Math.round(det.height);
        
        item.innerHTML = `
            <div class="detection-info-main">
                <div class="detection-name">${index + 1}. ${det.class_name}</div>
                <div class="detection-class">置信度: ${(det.confidence * 100).toFixed(2)}%</div>
            </div>
            <div class="detection-metrics">
                <span class="detection-confidence">${(det.confidence * 100).toFixed(1)}%</span>
                <span class="detection-size">尺寸: ${width}x${height}</span>
            </div>
        `;
        
        resultsList.appendChild(item);
    });
}

function clearUploadSection() {
    const canvas = document.getElementById('uploadCanvas');
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    document.getElementById('uploadResultsList').innerHTML = '<p class="no-results">暂无检测结果</p>';
    document.getElementById('clearUploadBtn').style.display = 'none';
    document.getElementById('imageInput').value = '';
    currentImageFile = null;
}

function initCameraDetection() {
    const startCameraBtn = document.getElementById('startCameraBtn');
    const stopCameraBtn = document.getElementById('stopCameraBtn');
    const captureBtn = document.getElementById('captureBtn');
    
    startCameraBtn.addEventListener('click', startCamera);
    stopCameraBtn.addEventListener('click', stopCamera);
    captureBtn.addEventListener('click', captureFrame);
}

function startCamera() {
    showLoading();
    
    const videoFeed = document.getElementById('videoFeed');
    const videoElement = document.getElementById('videoElement');
    const videoPlaceholder = document.getElementById('videoPlaceholder');
    const startCameraBtn = document.getElementById('startCameraBtn');
    const stopCameraBtn = document.getElementById('stopCameraBtn');
    const captureBtn = document.getElementById('captureBtn');
    const detectionStatus = document.getElementById('detectionStatus');
    const detectionCount = document.getElementById('detectionCount');
    const realTimeList = document.getElementById('realTimeList');
    
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        navigator.mediaDevices.getUserMedia({ 
            video: { 
                width: { ideal: 1280 },
                height: { ideal: 720 },
                facingMode: 'environment'
            } 
        })
        .then(function(stream) {
            mediaStream = stream;
            videoElement.srcObject = stream;
            videoElement.style.display = 'block';
            
            videoFeed.style.display = 'none';
            videoPlaceholder.style.display = 'none';
            
            startCameraBtn.style.display = 'none';
            stopCameraBtn.style.display = 'inline-block';
            captureBtn.style.display = 'inline-block';
            
            detectionStatus.textContent = '运行中';
            detectionStatus.className = 'status-value running';
            detectionCount.textContent = '0 个';
            
            realTimeList.innerHTML = '<p class="no-real-time">等待检测结果...</p>';
            
            isCameraRunning = true;
            
            startStatusPolling();
            
            hideLoading();
            showToast('摄像头已开启，实时检测中...', 'success');
        })
        .catch(function(error) {
            hideLoading();
            console.error('Camera error:', error);
            showToast('无法访问摄像头: ' + error.message, 'error');
        });
    } else {
        hideLoading();
        showToast('您的浏览器不支持摄像头API', 'error');
    }
}

function stopCamera() {
    const videoFeed = document.getElementById('videoFeed');
    const videoElement = document.getElementById('videoElement');
    const videoPlaceholder = document.getElementById('videoPlaceholder');
    const startCameraBtn = document.getElementById('startCameraBtn');
    const stopCameraBtn = document.getElementById('stopCameraBtn');
    const captureBtn = document.getElementById('captureBtn');
    const detectionStatus = document.getElementById('detectionStatus');
    const detectionCount = document.getElementById('detectionCount');
    const realTimeList = document.getElementById('realTimeList');
    
    if (mediaStream) {
        mediaStream.getTracks().forEach(function(track) {
            track.stop();
        });
        mediaStream = null;
    }
    
    videoElement.style.display = 'none';
    videoElement.srcObject = null;
    videoFeed.style.display = 'none';
    videoPlaceholder.style.display = 'block';
    
    startCameraBtn.style.display = 'inline-block';
    stopCameraBtn.style.display = 'none';
    captureBtn.style.display = 'none';
    
    detectionStatus.textContent = '已关闭';
    detectionStatus.className = 'status-value stopped';
    detectionCount.textContent = '0 个';
    
    realTimeList.innerHTML = '<p class="no-real-time">摄像头未开启，暂无检测结果</p>';
    
    isCameraRunning = false;
    
    stopStatusPolling();
    
    showToast('摄像头已关闭', 'success');
}

function startStatusPolling() {
    if (statusPollInterval) {
        clearInterval(statusPollInterval);
    }
    
    statusPollInterval = setInterval(function() {
        if (!isCameraRunning) {
            stopStatusPolling();
            return;
        }
        
        const videoElement = document.getElementById('videoElement');
        if (videoElement && videoElement.readyState >= 2) {
            sendFrameForDetection();
        }
    }, STATUS_POLL_INTERVAL);
}

function stopStatusPolling() {
    if (statusPollInterval) {
        clearInterval(statusPollInterval);
        statusPollInterval = null;
    }
}

function sendFrameForDetection() {
    const videoElement = document.getElementById('videoElement');
    const canvas = document.getElementById('cameraCanvas');
    const ctx = canvas.getContext('2d');
    
    if (!videoElement || videoElement.readyState < 2) {
        return;
    }
    
    const maxWidth = 800;
    const maxHeight = 500;
    let width = videoElement.videoWidth;
    let height = videoElement.videoHeight;
    
    if (width > maxWidth) {
        height = (maxWidth / width) * height;
        width = maxWidth;
    }
    if (height > maxHeight) {
        width = (maxHeight / height) * width;
        height = maxHeight;
    }
    
    canvas.width = width;
    canvas.height = height;
    ctx.drawImage(videoElement, 0, 0, width, height);
    
    const imageData = canvas.toDataURL('image/jpeg', 0.8);
    
    fetch('/camera_capture', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            image: imageData,
            saveToHistory: false
        })
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            updateCameraDetectionStatus(data);
            
            const ctx = canvas.getContext('2d');
            drawDetectionsOnCanvas(ctx, data.detections, 1, 1);
        }
    })
    .catch(error => {
        console.error('Detection error:', error);
    });
}

function updateCameraDetectionStatus(data) {
    const detectionCount = document.getElementById('detectionCount');
    const realTimeList = document.getElementById('realTimeList');
    const detections = data.detections;
    
    detectionCount.textContent = detections.length + ' 个';
    
    if (detections.length === 0) {
        realTimeList.innerHTML = '<p class="no-real-time">当前画面未检测到蘑菇真菌</p>';
        return;
    }
    
    realTimeList.innerHTML = '';
    
    detections.forEach((det, index) => {
        const item = document.createElement('div');
        item.className = 'real-time-item';
        
        const colors = [
            '#4CAF50', '#2196F3', '#FF9800', '#9C27B0',
            '#F44336', '#00BCD4', '#E91E63', '#3F51B5'
        ];
        const color = colors[index % colors.length];
        
        item.innerHTML = `
            <div class="real-time-indicator" style="background-color: ${color};"></div>
            <div class="real-time-info">
                <div class="real-time-name">${index + 1}. ${det.class_name}</div>
                <div class="real-time-confidence">置信度: ${(det.confidence * 100).toFixed(2)}%</div>
            </div>
        `;
        
        realTimeList.appendChild(item);
    });
}

function captureFrame() {
    const videoElement = document.getElementById('videoElement');
    const canvas = document.getElementById('cameraCanvas');
    
    if (!videoElement || videoElement.readyState < 2) {
        showToast('摄像头未就绪，请稍后重试', 'error');
        return;
    }
    
    showLoading();
    
    const width = videoElement.videoWidth;
    const height = videoElement.videoHeight;
    
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(videoElement, 0, 0, width, height);
    
    const imageData = canvas.toDataURL('image/jpeg', 0.9);
    
    fetch('/camera_capture', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            image: imageData,
            saveToHistory: true
        })
    })
    .then(response => response.json())
    .then(data => {
        hideLoading();
        
        if (data.success) {
            const detectionCount = data.detections.length;
            if (detectionCount > 0) {
                const mushroomNames = data.detections.map(d => d.class_name).join('、');
                showToast(`截图检测完成！检测到 ${detectionCount} 个目标: ${mushroomNames}`, 'success');
            } else {
                showToast('截图检测完成！未检测到蘑菇真菌', 'success');
            }
            
            updateCameraDetectionStatus(data);
        } else {
            showToast(data.error || '截图检测失败', 'error');
        }
    })
    .catch(error => {
        hideLoading();
        console.error('Capture error:', error);
        showToast('截图检测失败，请重试', 'error');
    });
}

function initHistoryManagement() {
    const refreshHistoryBtn = document.getElementById('refreshHistoryBtn');
    const clearHistoryBtn = document.getElementById('clearHistoryBtn');
    
    refreshHistoryBtn.addEventListener('click', loadHistory);
    clearHistoryBtn.addEventListener('click', clearHistory);
}

function loadHistory() {
    showLoading();
    
    fetch('/history')
    .then(response => response.json())
    .then(data => {
        hideLoading();
        
        if (data.success) {
            displayHistory(data.history);
        } else {
            showToast(data.error || '加载历史记录失败', 'error');
        }
    })
    .catch(error => {
        hideLoading();
        console.error('Error:', error);
        showToast('加载历史记录失败', 'error');
    });
}

function displayHistory(history) {
    const historyList = document.getElementById('historyList');
    historyList.innerHTML = '';
    
    if (history.length === 0) {
        historyList.innerHTML = '<p class="no-history">暂无检测历史记录</p>';
        return;
    }
    
    history.forEach((item, index) => {
        const historyItem = document.createElement('div');
        historyItem.className = 'history-item';
        
        const detectionsText = item.detections.length > 0 
            ? item.detections.map(d => `${d.class_name} (${(d.confidence * 100).toFixed(1)}%)`).join(', ')
            : '未检测到目标';
        
        historyItem.innerHTML = `
            <img src="${item.image_path}" alt="检测图片 ${item.id}" class="history-image" onerror="this.style.display='none'">
            <div class="history-info">
                <div class="history-timestamp">${item.timestamp}</div>
                <span class="history-type">${item.type === 'image' ? '图片检测' : '摄像头检测'}</span>
            </div>
            <div class="history-detections">
                <div class="history-detection-count">检测到 ${item.detections.length} 个目标</div>
                <div class="history-detection-list">${detectionsText}</div>
            </div>
        `;
        
        historyList.appendChild(historyItem);
    });
}

function clearHistory() {
    if (!confirm('确定要清空所有检测历史记录吗？')) {
        return;
    }
    
    showLoading();
    
    fetch('/history/clear', {
        method: 'POST'
    })
    .then(response => response.json())
    .then(data => {
        hideLoading();
        
        if (data.success) {
            loadHistory();
            showToast('历史记录已清空', 'success');
        } else {
            showToast(data.error || '清空历史记录失败', 'error');
        }
    })
    .catch(error => {
        hideLoading();
        console.error('Error:', error);
        showToast('清空历史记录失败', 'error');
    });
}

function showLoading() {
    document.getElementById('loadingOverlay').style.display = 'flex';
}

function hideLoading() {
    document.getElementById('loadingOverlay').style.display = 'none';
}

function showToast(message, type = 'success') {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.className = `toast ${type}`;
    toast.style.display = 'block';
    
    setTimeout(function() {
        toast.style.display = 'none';
    }, 4000);
}
