import mongoose from "mongoose";

const DownloadSchema = new mongoose.Schema({
  filename: { type: String, required: true },
  time: { type: String },
  createdAt: { type: Date, default: Date.now },
});

export default mongoose.model("Download", DownloadSchema);
