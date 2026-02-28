import express from "express";
import History from "../models/History.js";

const router = express.Router();

// 📜 Get all search history
router.get("/", async (req, res) => {
  try {
    const history = await History.find().sort({ _id: -1 }); // latest first
    res.json(history);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch history" });
  }
});

// 🗑️ Clear all history
router.delete("/", async (req, res) => {
  try {
    await History.deleteMany({});
    res.json({ message: "All history cleared." });
  } catch (err) {
    res.status(500).json({ error: "Failed to clear history" });
  }
});

export default router;
