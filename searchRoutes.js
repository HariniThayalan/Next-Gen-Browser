import express from "express";
import mongoose from "mongoose";

const router = express.Router();

// 🧠 Define Schema
const historySchema = new mongoose.Schema({
  query: String,
  ragOutput: String,
  svmOutput: String,
  time: { type: Date, default: Date.now },
});

// ✅ Create model (collection = "histories")
const History = mongoose.model("History", historySchema);

// 📩 POST → Save new search
router.post("/", async (req, res) => {
  try {
    const { query, ragOutput, svmOutput } = req.body;
    if (!query) return res.status(400).json({ error: "Query is required" });

    const newHistory = new History({ query, ragOutput, svmOutput });
    await newHistory.save();
    res.status(201).json(newHistory);
  } catch (err) {
    console.error("❌ Error saving history:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// 📤 GET → Get all histories (sorted by latest first)
router.get("/", async (req, res) => {
  try {
    const histories = await History.find().sort({ time: -1 });
    res.json(histories);
  } catch (err) {
    console.error("❌ Error fetching history:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// 🗑️ DELETE → Clear all history
router.delete("/", async (req, res) => {
  try {
    await History.deleteMany({});
    res.json({ message: "History cleared" });
  } catch (err) {
    console.error("❌ Error clearing history:", err);
    res.status(500).json({ error: "Server error" });
  }
});

export default router;
