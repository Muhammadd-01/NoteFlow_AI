const express = require('express');
const router = express.Router();
const Note = require('../models/Note');
const jwt = require('jsonwebtoken');

const SECRET_KEY = process.env.JWT_SECRET;

// Auth middleware
function auth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader) return res.status(401).json({ message: "No token ❌" });

  const token = authHeader.split(" ")[1];
  if (!token) return res.status(401).json({ message: "Invalid token ❌" });

  try {
    const decoded = jwt.verify(token, SECRET_KEY);
    req.userId = decoded.id;
    next();
  } catch (err) {
    return res.status(401).json({ message: "Token expired ❌" });
  }
}

// ================= SAVE NOTE =================
router.post('/save', auth, async (req, res) => {
  try {
    const { videoUrl, videoTitle, thumbnail, summary, keypoints, flashcards } = req.body;

    const note = new Note({
      userId: req.userId,
      videoUrl,
      videoTitle,
      thumbnail,
      summary,
      keypoints,
      flashcards
    });

    await note.save();

    res.status(201).json({ message: "Note saved ✔️", noteId: note._id });
  } catch (err) {
    console.log("Save note error:", err);
    res.status(500).json({ message: "Server error ❌" });
  }
});

// ================= GET ALL NOTES =================
router.get('/my', auth, async (req, res) => {
  try {
    const notes = await Note.find({ userId: req.userId }).sort({ createdAt: -1 });
    res.status(200).json(notes);
  } catch (err) {
    res.status(500).json({ message: "Server error ❌" });
  }
});

module.exports = router;
