const scraperService = require('../services/scraperService');
const langchainService = require('../services/langchainService');
const { validateQuizRequest } = require('../middleware/validation');

class QuizController {
  async generateQuiz(req, res) {
    const startTime = Date.now();
    
    try {
      console.log('New quiz generation request received');
      
      const { 
        url, 
        numQuestions = 3, 
        difficulty = 'medium', 
        questionTypes = ['multiple-choice'] 
      } = req.body;
      
      const validation = validateQuizRequest(req.body);
      if (validation.error) {
        return res.status(400).json({
          success: false,
          error: 'Validation failed',
          details: validation.error.issues || validation.error.details,
          timestamp: new Date().toISOString()
        });
      }
      
      const tokenUsage = langchainService.getTokenUsage();
      if (tokenUsage.used >= tokenUsage.limit) {
        return res.status(429).json({
          success: false,
          error: 'Daily token limit reached',
          message: `You have reached the daily limit of ${tokenUsage.limit} tokens. Please try again tomorrow.`,
          resetDate: tokenUsage.resetDate,
          timestamp: new Date().toISOString()
        });
      }
    
      await scraperService.validateUrl(url);
    
      console.log(`Scraping article from: ${url}`);
      const articleData = await scraperService.scrapeArticle(url);
      
      if (articleData.wordCount < 50) {
        return res.status(400).json({
          success: false,
          error: 'Insufficient content',
          message: 'The article does not contain enough content to generate a meaningful quiz.',
          wordCount: articleData.wordCount
        });
      }
      
      console.log(`Generating quiz with LangChain - ${numQuestions} questions, ${difficulty} difficulty`);
      const quiz = await langchainService.generateQuiz(articleData.content, {
        numQuestions: Math.min(numQuestions, 5), 
        difficulty,
        questionTypes
      });
      
      const processingTime = Date.now() - startTime;
      quiz.metadata = {
        source: {
          url: articleData.url,
          title: articleData.title,
          domain: articleData.domain,
          wordCount: articleData.wordCount,
          estimatedReadingTime: articleData.estimatedReadingTime
        },
        generation: {
          generatedAt: new Date().toISOString(),
          processingTimeMs: processingTime,
          numQuestions: quiz.questions.length,
          difficulty,
          questionTypes,
          framework: 'LangChain + Groq'
        },
        usage: {
          tokensUsed: tokenUsage.used,
          tokensRemaining: tokenUsage.limit - tokenUsage.used,
          percentage: tokenUsage.percentage
        }
      };
      
      console.log(`Quiz generated successfully in ${processingTime}ms`);
      
      res.json({
        success: true,
        quiz,
        performance: {
          processingTime: `${processingTime}ms`,
          cacheHit: false 
        },
        tokenUsage: {
          used: tokenUsage.used,
          remaining: tokenUsage.limit - tokenUsage.used,
          percentage: tokenUsage.percentage,
          dailyRequests: tokenUsage.dailyRequests
        }
      });
      
    } catch (error) {
      const processingTime = Date.now() - startTime;
      console.error('Quiz generation failed:', error.message);
      
      let statusCode = 500;
      let errorType = 'GENERATION_ERROR';
      
      if (error.message.includes('token limit')) {
        statusCode = 429;
        errorType = 'TOKEN_LIMIT_EXCEEDED';
      } else if (error.message.includes('Insufficient content') || error.message.includes('paywall')) {
        statusCode = 400;
        errorType = 'CONTENT_ERROR';
      } else if (error.message.includes('timeout') || error.message.includes('network')) {
        statusCode = 408;
        errorType = 'NETWORK_ERROR';
      } else if (error.message.includes('Invalid URL')) {
        statusCode = 400;
        errorType = 'URL_ERROR';
      }
      
      res.status(statusCode).json({
        success: false,
        error: errorType,
        message: error.message,
        timestamp: new Date().toISOString(),
        processingTime: `${processingTime}ms`
      });
    }
  }
  
  async getTokenUsage(req, res) {
    try {
      const usage = langchainService.getTokenUsage();
      res.json({
        success: true,
        tokenUsage: usage,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      console.error('Error fetching token usage:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch token usage',
        message: error.message
      });
    }
  }
  
  async resetTokenUsage(req, res) {
    try {
      langchainService.resetTokenUsage();
      res.json({
        success: true,
        message: 'Token usage reset successfully',
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      console.error('Error resetting token usage:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to reset token usage',
        message: error.message
      });
    }
  }
  
  async clearCache(req, res) {
    try {
      langchainService.clearCache();
      res.json({
        success: true,
        message: 'Cache cleared successfully',
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      console.error('Error clearing cache:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to clear cache',
        message: error.message
      });
    }
  }
}

module.exports = new QuizController();