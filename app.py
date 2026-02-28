# app.py
from flask import Flask, request, jsonify, render_template
from flask_cors import CORS
from tfidf_svm import main as svm_main   # your SVM TF-IDF pipeline
from rag_model import main as rag_main   # your RAG pipeline
import warnings
warnings.filterwarnings("ignore", category=DeprecationWarning)
import io
import sys
import time
import logging
log = logging.getLogger("werkzeug")
log.setLevel(logging.ERROR)
import logging
logging.getLogger("transformers").setLevel(logging.ERROR)
logging.getLogger("sentence_transformers").setLevel(logging.ERROR)
logging.getLogger("faiss").setLevel(logging.ERROR)

# ---------------------- FLASK SETUP ----------------------
app = Flask(__name__, template_folder="templates")
CORS(app)  # Allow React frontend (port 3000) to communicate with Flask (port 5001)


# ---------------------- HOME PAGE ----------------------
@app.route("/")
def home():
    """
    Serves the HTML frontend (index.html).
    Make sure your 'index.html' is in the 'templates' folder.
    """
    return render_template("index.html")


# ---------------------- API ENDPOINT ----------------------
@app.route("/api/query", methods=["POST"])
def query():
    """
    Expects JSON: {"query": "Your question here"}
    Returns both SVM and RAG outputs.
    """
    data = request.get_json()
    query_text = data.get("query", None)

    if not query_text:
        return jsonify({"error": "No query provided"}), 400

    # ---------------- SVM TF-IDF ----------------
    try:
        print("⚙ Running SVM TF-IDF pipeline...")
        old_stdout = sys.stdout
        sys.stdout = mystdout = io.StringIO()
        svm_main(query_text)
        sys.stdout = old_stdout
        svm_output = mystdout.getvalue().strip()
    except Exception as e:
        svm_output = f"❌ Error in SVM TF-IDF: {str(e)}"

    # ---------------- RAG MODEL ----------------
    try:
        print("🧠 Running RAG pipeline...")
        old_stdout = sys.stdout
        sys.stdout = mystdout = io.StringIO()
        rag_main(query_text)
        sys.stdout = old_stdout
        rag_output = mystdout.getvalue().strip()

        # Automatically stop if finished generating output
        if "Final RAG Answer" in rag_output:
            print("✅ RAG pipeline completed successfully.")
    except Exception as e:
        rag_output = f"❌ Error in RAG pipeline: {str(e)}"

    # ---------------- RESPONSE ----------------
    response = jsonify({
        "query": query_text,
        "svm_output": svm_output,
        "rag_output": rag_output
    })
    response.headers.add("Access-Control-Allow-Origin", "*")
    return response
# ---------------------- MAIN ----------------------
if __name__ == "__main__":
    print("🚀 Flask server started on http://localhost:5001")
    app.run(host="0.0.0.0", port=5001, debug=False, use_reloader=False)

