from flask import Flask, render_template, request, jsonify
from ultralytics import YOLO
from PIL import Image
import numpy as np
import cv2
import io
import base64
import os

app = Flask(__name__)

MODEL_PATH = "yolo26m.pt"

# Load the model once when the server starts
model = YOLO(MODEL_PATH)


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/detect", methods=["POST"])
def detect():
    try:
        image_bytes = request.files.get("image")
        if image_bytes is None:
            return jsonify({"error": "Nenhuma imagem recebida."}), 400

        pil_image = Image.open(image_bytes.stream).convert("RGB")
        rgb = np.array(pil_image)
        bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)

        confidence = request.form.get("confidence", "0.40")
        confidence = max(0.10, min(0.90, float(confidence)))

        result = model.predict(
            source=bgr,
            conf=confidence,
            verbose=False
        )[0]

        detections = []
        if result.boxes is not None:
            for box in result.boxes:
                xyxy = box.xyxy[0].tolist()
                cls_id = int(box.cls[0].item())
                conf = float(box.conf[0].item())
                detections.append({
                    "name": result.names[cls_id],
                    "confidence": conf,
                    "box": xyxy
                })

        # Annotated image for uploaded-image mode
        annotated_bgr = result.plot()
        annotated_rgb = cv2.cvtColor(annotated_bgr, cv2.COLOR_BGR2RGB)
        annotated_pil = Image.fromarray(annotated_rgb)

        output = io.BytesIO()
        annotated_pil.save(output, format="JPEG", quality=85)
        annotated_base64 = base64.b64encode(output.getvalue()).decode("utf-8")

        return jsonify({
            "detections": detections,
            "image": "data:image/jpeg;base64," + annotated_base64,
            "image_width": pil_image.width,
            "image_height": pil_image.height
        })

    except Exception as error:
        return jsonify({"error": str(error)}), 500


if __name__ == "__main__":
    # localhost works for camera access in the browser.
    # For phone access over the network, HTTPS may be required for camera permissions.
    app.run(host="0.0.0.0", port=5000, debug=False)
