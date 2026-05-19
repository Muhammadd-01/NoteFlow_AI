const express = require('express');
const router = express.Router();
const Feedback = require('../models/Feedback');

// ================= SUBMIT FEEDBACK =================
router.post('/submit', async (req, res) => {
  try {
    const { name, email, rating, message } = req.body;

    if (!name || !email || !rating || !message) {
      return res.status(400).json({ message: "All fields required ❌" });
    }

    const feedback = new Feedback({ name, email, rating, message });
    await feedback.save();

    res.status(201).json({ message: "Feedback submitted ✔️" });
  } catch (err) {
    console.log("Feedback error:", err);
    res.status(500).json({ message: "Server error ❌" });
  }
});

// ================= GET ALL FEEDBACK (public) =================
router.get('/all', async (req, res) => {
  try {
    const feedbacks = await Feedback.find().sort({ createdAt: -1 }).limit(20);
    res.status(200).json(feedbacks);
  } catch (err) {
    res.status(500).json({ message: "Server error ❌" });
  }
});

module.exports = router;
