import mongoose from 'mongoose';

const analysisSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['url', 'policy'], required: true },
    input: { type: String, required: true, maxlength: 2048 },
    score: { type: Number, min: 0, max: 100 },
    category: { type: String },
    summary: { type: String, maxlength: 1000 },
  },
  { timestamps: true }
);

export default mongoose.model('Analysis', analysisSchema);
