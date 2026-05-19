const express = require('express');
const router = express.Router();
const User = require('../models/User');
const jwt = require('jsonwebtoken');

const SECRET_KEY = process.env.JWT_SECRET;


// ================= SIGNUP =================
router.post('/signup', async (req, res) => {
  try {
    const { name, email, password } = req.body;

    const existingUser = await User.findOne({ email });

    if (existingUser) {
      return res.status(400).json({ message: "User already exists ❌" });
    }

    const newUser = new User({ name, email, password });
    await newUser.save();

    res.status(201).json({
      message: "Signup successful ✔️"
    });

  } catch (err) {
    res.status(500).json({ message: "Server error ❌" });
  }
});


// ================= LOGIN =================
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });

    if (!user) {
      return res.status(400).json({ message: "User not found ❌" });
    }

    if (user.password !== password) {
      return res.status(400).json({ message: "Invalid password ❌" });
    }

    const token = jwt.sign(
      { id: user._id, email: user.email },
      SECRET_KEY,
      { expiresIn: "7d" }
    );

    res.status(200).json({
      message: "Login successful ✔️",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email
      }
    });

  } catch (err) {
    res.status(500).json({ message: "Server error ❌" });
  }
});

// ================= GET CURRENT USER (/me) =================
router.get('/me', async (req, res) => {

  try {

    // =========================================
    // GET HEADER
    // =========================================
    const authHeader =
      req.headers.authorization;

    if (!authHeader) {

      return res.status(401).json({
        message: "No token provided ❌"
      });
    }

    // =========================================
    // REMOVE "Bearer "
    // =========================================
    const token =
      authHeader.split(" ")[1];

    if (!token) {

      return res.status(401).json({
        message: "Invalid token ❌"
      });
    }

    // =========================================
    // VERIFY TOKEN
    // =========================================
    const decoded = jwt.verify(
      token,
      SECRET_KEY
    );

    // =========================================
    // FIND USER
    // =========================================
    const user =
      await User.findById(decoded.id)
      .select("-password");

    if (!user) {

      return res.status(404).json({
        message: "User not found ❌"
      });
    }

    // =========================================
    // RESPONSE
    // =========================================
    res.status(200).json({

      id: user._id,

      name: user.name,

      email: user.email
    });

  } catch (err) {

    console.log(err);

    res.status(401).json({
      message: "Invalid token ❌"
    });
  }
});

module.exports = router;