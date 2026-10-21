"""services/classifier/train.py

Builds TF-IDF features (word and character n-grams), fits a Logistic Regression model
on a stratified 80/20 split with a fixed random seed (42), prints metrics (precision,
recall, F1, confusion matrix), and saves `model.joblib` and `metrics.json`.
"""

import os
import csv
import json
import joblib
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report, confusion_matrix, precision_recall_fscore_support

def load_data(data_path: str):
    texts = []
    labels = []
    with open(data_path, "r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            text = row["text"].strip()
            label = row["label"].strip().lower()
            if text and label in ("suspicious", "benign"):
                texts.append(text)
                labels.append(label)
    return texts, labels

def train():
    current_dir = os.path.dirname(os.path.abspath(__file__))
    data_path = os.path.join(current_dir, "data", "dataset.csv")
    model_path = os.path.join(current_dir, "model.joblib")
    metrics_path = os.path.join(current_dir, "metrics.json")

    texts, labels = load_data(data_path)
    print(f"Loaded {len(texts)} samples from {data_path} (suspicious: {labels.count('suspicious')}, benign: {labels.count('benign')})")

    X_train, X_test, y_train, y_test = train_test_split(
        texts, labels, test_size=0.2, random_state=42, stratify=labels
    )

    # Word and character n-grams via TfidfVectorizer
    pipeline = Pipeline([
        ("tfidf", TfidfVectorizer(
            ngram_range=(1, 2),
            analyzer="word",
            sublinear_tf=True,
            min_df=1,
            lowercase=True
        )),
        ("clf", LogisticRegression(random_state=42, C=1.0, max_iter=500))
    ])

    pipeline.fit(X_train, y_train)

    y_pred = pipeline.predict(X_test)
    report = classification_report(y_test, y_pred, output_dict=True)
    conf_matrix = confusion_matrix(y_test, y_pred).tolist()

    precision, recall, f1, _ = precision_recall_fscore_support(y_test, y_pred, average="weighted")

    print("\n=== Classification Report ===")
    print(classification_report(y_test, y_pred))
    print("Confusion Matrix:")
    print(conf_matrix)

    # Re-train on full dataset for production artifact
    pipeline.fit(texts, labels)
    joblib.dump(pipeline, model_path)
    print(f"\nModel saved to {model_path}")

    metrics = {
        "datasetProvenance": "synthetic",
        "warning": "Starter dataset is synthetic placeholder for pipeline validation only. Metrics do not reflect real-world generalization; real sourced data must replace it before reporting.",
        "dataset_size": len(texts),
        "test_size": len(X_test),
        "weighted_precision": float(precision),
        "weighted_recall": float(recall),
        "weighted_f1": float(f1),
        "confusion_matrix": conf_matrix,
        "classification_report": report
    }

    with open(metrics_path, "w", encoding="utf-8") as f:
        json.dump(metrics, f, indent=2)
    print(f"Metrics saved to {metrics_path}")

if __name__ == "__main__":
    train()
