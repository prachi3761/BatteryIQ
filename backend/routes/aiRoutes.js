
const express = require('express');
const { GoogleGenAI } = require('@google/genai');

const router = express.Router();

router.get('/status', async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({
        ok: false,
        error: 'GEMINI_API_KEY is missing'
      });
    }

    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY
    });

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: 'Reply with the single word OK.'
    });

    if (!response.text) {
      throw new Error('Gemini returned an empty response');
    }

    res.json({
      ok: true,
      model: 'gemini-3.8-flash',
      message: 'Gemini AI connection successful'
    });

  } catch (error) {
    console.error('AI status check failed:', error.message);

    res.status(500).json({
      ok: false,
      error: error.message
    });
  }
});

module.exports = router;
