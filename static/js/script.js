const imageInput = document.getElementById("imageInput");
const originalImage = document.getElementById("originalImage");
const resultImage = document.getElementById("resultImage");
const resultEmpty = document.getElementById("resultEmpty");
const confidenceSlider = document.getElementById("confidence");
const confidenceValue = document.getElementById("confidenceValue");
const uploadPanel = document.getElementById("uploadPanel");
const cameraPanel = document.getElementById("cameraPanel");
const modeButtons = document.querySelectorAll(".mode-button");
const messageBox = document.getElementById("message");

const video = document.getElementById("cameraVideo");
const canvas = document.getElementById("overlayCanvas");
const canvasContext = canvas.getContext("2d");
const cameraPlaceholder = document.getElementById("cameraPlaceholder");
const startCameraButton = document.getElementById("startCamera");
const stopCameraButton = document.getElementById("stopCamera");
const cameraStatus = document.getElementById("cameraStatus");

let currentMode = "upload";
let cameraStream = null;
let cameraTimer = null;
let requestInProgress = false;
let latestDetections = [];
let lastCameraInference = 0;
const CAMERA_INFERENCE_INTERVAL = 450;

confidenceSlider.addEventListener("input", () => {
  confidenceValue.textContent = `${confidenceSlider.value}%`;
});

document.getElementById("navAnalysis").addEventListener("click", () => {
  document.getElementById("analysisPage").classList.remove("hidden");
  document.getElementById("aboutPage").classList.add("hidden");
  document.getElementById("navAnalysis").classList.add("active");
  document.getElementById("navAbout").classList.remove("active");
});

document.getElementById("navAbout").addEventListener("click", () => {
  document.getElementById("analysisPage").classList.add("hidden");
  document.getElementById("aboutPage").classList.remove("hidden");
  document.getElementById("navAbout").classList.add("active");
  document.getElementById("navAnalysis").classList.remove("active");
});

modeButtons.forEach(button => {
  button.addEventListener("click", async () => {
    const mode = button.dataset.mode;
    if (mode === currentMode) return;

    if (currentMode === "camera") await stopCamera();

    currentMode = mode;
    modeButtons.forEach(item => item.classList.toggle("active", item === button));
    uploadPanel.classList.toggle("hidden", mode !== "upload");
    cameraPanel.classList.toggle("hidden", mode !== "camera");
    hideMessage();
  });
});

imageInput.addEventListener("change", async () => {
  const file = imageInput.files[0];
  if (!file) return;

  const url = URL.createObjectURL(file);
  originalImage.src = url;
  originalImage.classList.remove("hidden");
  document.querySelector("#originalStage .empty-state").classList.add("hidden");
  resultImage.classList.add("hidden");
  resultEmpty.classList.remove("hidden");
  showMessage("Processando imagem...", false);

  const formData = new FormData();
  formData.append("image", file);
  formData.append("confidence", confidenceSlider.value / 100);

  try {
    const response = await fetch("/api/detect", { method: "POST", body: formData });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Falha na análise.");

    resultImage.src = data.image;
    resultImage.classList.remove("hidden");
    resultEmpty.classList.add("hidden");
    updateDetectionList(data.detections);
    hideMessage();
  } catch (error) {
    showMessage(error.message || "Não foi possível analisar a imagem.", true);
  }
});

async function startCamera() {
  hideMessage();
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    showMessage("Este navegador não permite acesso à câmera neste endereço. Use localhost ou HTTPS.", true);
    return;
  }

  try {
    cameraStatus.textContent = "Solicitando permissão da câmera...";
    cameraStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "environment", width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false
    });

    video.srcObject = cameraStream;
    await video.play();

    cameraPlaceholder.classList.add("hidden");
    startCameraButton.disabled = true;
    stopCameraButton.disabled = false;
    cameraStatus.textContent = "Câmera ativa · detectando objetos";

    fitCanvas();
    window.addEventListener("resize", fitCanvas);
    cameraTimer = setInterval(processCameraFrame, 100);
  } catch (error) {
    cameraStatus.textContent = "Não foi possível iniciar a câmera.";
    showMessage("A câmera não iniciou. Verifique a permissão do navegador e se outro aplicativo está usando a webcam.", true);
  }
}

async function stopCamera() {
  if (cameraTimer) {
    clearInterval(cameraTimer);
    cameraTimer = null;
  }
  if (cameraStream) {
    cameraStream.getTracks().forEach(track => track.stop());
    cameraStream = null;
  }
  video.srcObject = null;
  canvasContext.clearRect(0, 0, canvas.width, canvas.height);
  cameraPlaceholder.classList.remove("hidden");
  startCameraButton.disabled = false;
  stopCameraButton.disabled = true;
  cameraStatus.textContent = "Câmera desligada";
  requestInProgress = false;
  window.removeEventListener("resize", fitCanvas);
}

startCameraButton.addEventListener("click", startCamera);
stopCameraButton.addEventListener("click", stopCamera);

function fitCanvas() {
  const rect = video.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  canvas.width = Math.round(rect.width * devicePixelRatio);
  canvas.height = Math.round(rect.height * devicePixelRatio);
  canvas.style.width = `${rect.width}px`;
  canvas.style.height = `${rect.height}px`;
  drawDetections(latestDetections);
}

async function processCameraFrame() {
  if (!cameraStream || video.readyState < 2 || requestInProgress) return;

  const now = performance.now();
  if (now - lastCameraInference < CAMERA_INFERENCE_INTERVAL) return;
  lastCameraInference = now;
  requestInProgress = true;

  try {
    const frameCanvas = document.createElement("canvas");
    const width = Math.min(video.videoWidth, 640);
    const height = Math.round(video.videoHeight * width / video.videoWidth);
    frameCanvas.width = width;
    frameCanvas.height = height;
    frameCanvas.getContext("2d").drawImage(video, 0, 0, width, height);

    const blob = await new Promise(resolve => frameCanvas.toBlob(resolve, "image/jpeg", 0.75));
    if (!blob) return;

    const formData = new FormData();
    formData.append("image", blob, "camera.jpg");
    formData.append("confidence", confidenceSlider.value / 100);

    const response = await fetch("/api/detect", { method: "POST", body: formData });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Falha na detecção.");

    latestDetections = data.detections || [];
    drawDetections(latestDetections);
    updateDetectionList(latestDetections);
  } catch (error) {
    cameraStatus.textContent = "Erro ao processar quadro";
  } finally {
    requestInProgress = false;
  }
}

function drawDetections(detections) {
  if (!video.videoWidth || !video.videoHeight) return;

  const rect = video.getBoundingClientRect();
  const videoRatio = video.videoWidth / video.videoHeight;
  const displayRatio = rect.width / rect.height;

  // Match the canvas to the video element's object-fit: contain display area
  let displayWidth = rect.width;
  let displayHeight = rect.height;
  let offsetX = 0;
  let offsetY = 0;

  if (videoRatio > displayRatio) {
    displayHeight = rect.width / videoRatio;
    offsetY = (rect.height - displayHeight) / 2;
  } else {
    displayWidth = rect.height * videoRatio;
    offsetX = (rect.width - displayWidth) / 2;
  }

  canvasContext.clearRect(0, 0, canvas.width, canvas.height);
  canvasContext.save();
  canvasContext.scale(devicePixelRatio, devicePixelRatio);

  const scaleX = displayWidth / video.videoWidth;
  const scaleY = displayHeight / video.videoHeight;

  detections.forEach(item => {
    const [x1, y1, x2, y2] = item.box;
    const x = offsetX + x1 * scaleX;
    const y = offsetY + y1 * scaleY;
    const w = (x2 - x1) * scaleX;
    const h = (y2 - y1) * scaleY;
    const label = `${item.name} ${(item.confidence * 100).toFixed(0)}%`;

    canvasContext.strokeStyle = "#a3e635";
    canvasContext.lineWidth = 2;
    canvasContext.strokeRect(x, y, w, h);

    canvasContext.font = "bold 13px Arial";
    const labelWidth = canvasContext.measureText(label).width + 12;
    canvasContext.fillStyle = "#a3e635";
    canvasContext.fillRect(x, Math.max(0, y - 23), labelWidth, 23);
    canvasContext.fillStyle = "#111827";
    canvasContext.fillText(label, x + 6, Math.max(15, y - 7));
  });

  canvasContext.restore();
}

function updateDetectionList(detections) {
  const list = document.getElementById("detectionsList");
  const total = detections.length;
  const uniqueNames = new Set(detections.map(item => item.name));
  const average = total
    ? detections.reduce((sum, item) => sum + item.confidence, 0) / total
    : null;

  document.getElementById("totalObjects").textContent = total;
  document.getElementById("uniqueObjects").textContent = uniqueNames.size;
  document.getElementById("averageConfidence").textContent = average === null ? "—" : `${Math.round(average * 100)}%`;
  document.getElementById("detectionCount").textContent = `${total} detecções`;

  if (!total) {
    list.innerHTML = '<div class="list-empty">Nenhum objeto detectado com a confiança atual.</div>';
    return;
  }

  const counts = {};
  detections.forEach(item => {
    counts[item.name] = (counts[item.name] || 0) + 1;
  });

  list.innerHTML = "";
  Object.entries(counts).forEach(([name, count]) => {
    const row = document.createElement("div");
    row.className = "detection-row";
    row.innerHTML = `<span class="detection-name"></span><span class="detection-confidence">${count} unidade(s)</span>`;
    row.querySelector(".detection-name").textContent = name;
    list.appendChild(row);
  });
}

function showMessage(text, isError) {
  messageBox.textContent = text;
  messageBox.classList.remove("hidden");
  messageBox.classList.toggle("error", Boolean(isError));
}

function hideMessage() {
  messageBox.classList.add("hidden");
}
