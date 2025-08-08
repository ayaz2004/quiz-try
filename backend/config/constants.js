module.exports = {
  RATE_LIMITS: {
    QUIZ_GENERATION: {
      windowMs: 60 * 60 * 1000, 
      max: 5
    },
    GENERAL: {
      windowMs: 15 * 60 * 1000, 
      max: 30
    },
    GLOBAL: {
      windowMs: 15 * 60 * 1000, 
      max: 50
    }
  },

  TOKENS: {
    DAILY_LIMIT: 500,
    WARNING_THRESHOLD: 400,
    ESTIMATED_TOKENS_PER_REQUEST: 300
  },

  SCRAPING: {
    TIMEOUT: 30000,
    MAX_CONTENT_LENGTH: 4000,
    MIN_CONTENT_LENGTH: 100,
    USER_AGENT: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
  },

  QUIZ: {
    MIN_QUESTIONS: 1,
    MAX_QUESTIONS: 5,
    DEFAULT_QUESTIONS: 3,
    SUPPORTED_TYPES: ['multiple-choice', 'true-false'],
    SUPPORTED_DIFFICULTIES: ['easy', 'medium', 'hard']
  },

  CACHE: {
    TTL: 3600, 
    MAX_KEYS: 100
  }
};