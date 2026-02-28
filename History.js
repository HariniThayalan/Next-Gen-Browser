import mongoose from "mongoose";

const searchHistorySchema = new mongoose.Schema({
  query: { type: String, required: true },
  timestamp: { type: Date, default: Date.now },
});

export default mongoose.model("History", searchHistorySchema);
