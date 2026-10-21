"""services/classifier/tests/test_classifier.py

Unit and integration tests for FastAPI app and classification logic.
"""

from fastapi.testclient import TestClient
from services.classifier.app import app

client = TestClient(app)

def test_health():
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["model_loaded"] is True
    assert data["datasetProvenance"] == "synthetic"
    assert "warning" in data

def test_classify_suspicious_text():
    response = client.post("/classify", json={
        "text": "Congratulations! You won scholarship of Rs 50000. Send registration fee Rs 1500 to upi."
    })
    assert response.status_code == 200
    data = response.json()
    assert data["label"] == "suspicious"
    assert data["probability"] >= 0.50
    assert len(data["topTerms"]) > 0
    assert data["scamType"] == "scholarship_scam"

def test_classify_benign_text():
    response = client.post("/classify", json={
        "text": "Please return the library book borrowed on Monday to avoid late fee. Check portal."
    })
    assert response.status_code == 200
    data = response.json()
    assert data["label"] == "benign"
    assert data["probability"] < 0.50
    assert data["scamType"] == "unknown"

def test_classify_empty_text():
    response = client.post("/classify", json={"text": "   "})
    assert response.status_code == 400
