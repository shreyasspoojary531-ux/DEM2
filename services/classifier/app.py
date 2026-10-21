"""services/classifier/app.py

FastAPI microservice exposing:
- GET /health -> { "status": "ok", "model_loaded": bool }
- POST /classify -> {
    "probability": float (0..1),
    "label": "suspicious" | "benign",
    "topTerms": list[str],
    "scamType": "scholarship_scam" | "recruitment_fraud" | ... | "unknown"
  }
"""

import os
from typing import List, Optional
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
import joblib

app = FastAPI(title="Opportunity Verifier Classifier Service", version="0.1.0")

MODEL_PATH = os.path.join(os.path.dirname(__file__), "model.joblib")
model = None

def get_model():
    global model
    if model is None and os.path.exists(MODEL_PATH):
        try:
            model = joblib.load(MODEL_PATH)
        except Exception as e:
            print(f"Error loading model: {e}")
    return model

class ClassifyRequest(BaseModel):
    text: str = Field(..., min_length=1, description="Message or offer text to classify")

class ClassifyResponse(BaseModel):
    probability: float = Field(..., ge=0.0, le=1.0)
    label: str = Field(..., pattern="^(suspicious|benign)$")
    topTerms: List[str] = Field(default_factory=list)
    scamType: str = Field(default="unknown")

@app.on_event("startup")
def startup():
    get_model()

@app.get("/health")
def health():
    m = get_model()
    return {
        "status": "ok",
        "model_loaded": m is not None,
        "datasetProvenance": "synthetic",
        "warning": "Starter dataset is synthetic placeholder for pipeline validation only. Metrics do not reflect real-world generalization; real sourced data must replace it before reporting."
    }

def infer_scam_type(text: str, label: str) -> str:
    if label != "suspicious":
        return "unknown"
    t = text.lower()
    if "scholarship" in t or "olympiad" in t or "grant" in t:
        return "scholarship_scam"
    if "task" in t or "review" in t or "like" in t or "typing" in t or "data entry" in t or "vip" in t:
        return "task_scam"
    if "rent" in t and ("account" in t or "atm" in t or "sim" in t or "card" in t):
        return "mule_solicitation"
    if "intern" in t or "hire" in t or "job" in t or "placement" in t or "recruiter" in t or "offer letter" in t:
        return "recruitment_fraud"
    if "contest" in t or "won" in t or "prize" in t or "lucky draw" in t:
        return "contest_fraud"
    if "loan" in t or "credit" in t:
        return "loan_scam"
    return "generic_suspicious"

def extract_top_terms(text: str, clf_pipeline, max_terms: int = 5) -> List[str]:
    try:
        vec = clf_pipeline.named_steps.get("tfidf")
        clf = clf_pipeline.named_steps.get("clf")
        if not vec or not clf:
            return []

        # Find features present in text
        feature_names = vec.get_feature_names_out()
        coefs = clf.coef_[0]  # Positive coefs correspond to class 'suspicious'

        # Transform single document
        X = vec.transform([text])
        non_zero_indices = X.nonzero()[1]

        # Score features by weight * tfidf
        scored = []
        for idx in non_zero_indices:
            weight = coefs[idx]
            tfidf_val = X[0, idx]
            if weight > 0:  # Contributing towards suspicious
                scored.append((feature_names[idx], weight * tfidf_val))

        scored.sort(key=lambda x: x[1], reverse=True)
        return [term for term, _ in scored[:max_terms]]
    except Exception:
        return []

@app.post("/classify", response_model=ClassifyResponse)
def classify(req: ClassifyRequest):
    m = get_model()
    if m is None:
        raise HTTPException(status_code=503, detail="Classifier model not loaded")

    text = req.text.strip()
    if not text:
        raise HTTPException(status_code=400, detail="Empty text provided")

    try:
        classes = list(m.classes_)
        suspicious_idx = classes.index("suspicious")
        proba = float(m.predict_proba([text])[0][suspicious_idx])
        label = "suspicious" if proba >= 0.50 else "benign"

        top_terms = extract_top_terms(text, m, max_terms=5) if label == "suspicious" else []
        scam_type = infer_scam_type(text, label)

        return ClassifyResponse(
            probability=round(proba, 4),
            label=label,
            topTerms=top_terms,
            scamType=scam_type
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Classification failed: {str(e)}")
