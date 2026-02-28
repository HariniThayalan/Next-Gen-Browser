import express from "express";
import History from "../models/History.js";

const router = express.Router();

// 🔍 Handle search request
router.post("/", async (req, res) => {
  try {
    const { query } = req.body;

    // Dummy AI responses — replace with your real ML logic
    const svm_output = `SVM Result for "${query}"`;
    const rag_output = `RAG Output for "${query}"`;

    // ✅ Save search result to MongoDB
    const record = new History({ query, svm_output, rag_output });
    await record.save();

    res.json({ svm_output, rag_output });
  } catch (err) {
    console.error("Error processing query:", err);
    res.status(500).json({ error: "Server error" });
  }
});

export default router;
