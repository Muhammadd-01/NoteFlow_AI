const mongoose = require('mongoose');

const noteSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  videoUrl: { type: String, required: true },
  videoTitle: { type: String, default: 'YouTube Video' },
  thumbnail: { type: String, default: '' },
  summary: { type: String, default: '' },
  keypoints: [{ type: String }],
  flashcards: [{
    q: { type: String },
    a: { type: String }
  }],
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Note', noteSchema);
