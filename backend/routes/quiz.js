const express = require('express');
const rateLimit = require('express-rate-limit');
const quizController = require('../controllers/quizController');

const router = express.Router();

const quizGenerationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, 
  max: 5, 
  message: {
    error: 'RATE_LIMIT_EXCEEDED',
    message: 'Too many quiz generation requests. Please wait before generating more quizzes.',
    retryAfter: '1 hour'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, 
  max: 30,
  message: {
    error: 'RATE_LIMIT_EXCEEDED',
    message: 'Too many requests. Please slow down.',
    retryAfter: '15 minutes'
  }
});

router.post('/generate', quizGenerationLimiter, quizController.generateQuiz);

router.get('/token-usage', generalLimiter, quizController.getTokenUsage);

router.post('/reset-tokens', generalLimiter, quizController.resetTokenUsage);
router.post('/clear-cache', generalLimiter, quizController.clearCache);

router.get('/test', (req, res) => {
  res.json({
    success: true,
    message: 'Quiz API is working!',
    timestamp: new Date().toISOString(),
    endpoints: {
      generate: 'POST /api/quiz/generate',
      tokenUsage: 'GET /api/quiz/token-usage',
      resetTokens: 'POST /api/quiz/reset-tokens',
      clearCache: 'POST /api/quiz/clear-cache'
    }
  });
});

module.exports = router;