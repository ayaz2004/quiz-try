const { z } = require('zod');

const quizRequestSchema = z.object({
  url: z.string()
    .url('Please provide a valid URL')
    .min(10, 'URL is too short')
    .max(2000, 'URL is too long')
    .refine(url => {
      try {
        const urlObj = new URL(url);
        return ['http:', 'https:'].includes(urlObj.protocol);
      } catch {
        return false;
      }
    }, 'Only HTTP and HTTPS URLs are allowed'),
    
  numQuestions: z.number()
    .int('Number of questions must be an integer')
    .min(1, 'Minimum 1 question required')
    .max(5, 'Maximum 5 questions allowed')
    .default(3),
    
  difficulty: z.enum(['easy', 'medium', 'hard'])
    .default('medium'),
    
  questionTypes: z.array(
    z.enum(['multiple-choice', 'true-false'])
  ).min(1, 'At least one question type must be specified')
   .default(['multiple-choice'])
});

function validateQuizRequest(data) {
  try {
    const validated = quizRequestSchema.parse(data);
    return { success: true, data: validated };
  } catch (error) {
    return { 
      success: false, 
      error: {
        type: 'VALIDATION_ERROR',
        issues: error.errors || error.details
      }
    };
  }
}

function validateUrlSecurity(url) {
  try {
    const urlObj = new URL(url);
    
    const allowedProtocols = ['http:', 'https:'];
    if (!allowedProtocols.includes(urlObj.protocol)) {
      throw new Error('Only HTTP and HTTPS protocols are allowed');
    }
    
    const blockedHosts = [
      'localhost', '127.0.0.1', '0.0.0.0', '::1',
      '10.', '172.16.', '192.168.', '169.254.'
    ];
    
    const isBlockedHost = blockedHosts.some(blocked => 
      urlObj.hostname.startsWith(blocked) || urlObj.hostname === blocked
    );
    
    if (isBlockedHost) {
      throw new Error('Local and internal URLs are not allowed');
    }
    
    return true;
  } catch (error) {
    throw new Error(`URL security validation failed: ${error.message}`);
  }
}

module.exports = {
  validateQuizRequest,
  validateUrlSecurity,
  schemas: {
    quizRequest: quizRequestSchema
  }
};