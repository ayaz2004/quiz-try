const { ChatGroq } = require('@langchain/groq');
const { PromptTemplate } = require('@langchain/core/prompts');
const { StructuredOutputParser } = require('langchain/output_parsers');
const { z } = require('zod');
const NodeCache = require('node-cache');

class LangChainQuizService {
  constructor() {
    this.cache = new NodeCache({ stdTTL: 3600 });
    this.tokenUsage = { 
      used: 0, 
      limit: 500, 
      resetDate: new Date(),
      dailyRequests: 0 
    };
    
    try {
      this.llm = new ChatGroq({
        apiKey: process.env.GROQ_API_KEY,
        model: "llama3-8b-8192",
        temperature: 0.3,
        maxTokens: 400,
        topP: 0.8,
      });
    } catch (error) {
      console.error('Failed to initialize Groq LLM:', error);
      throw new Error('LLM initialization failed. Check your GROQ_API_KEY.');
    }

    this.quizSchema = z.object({
      title: z.string().describe("Title of the quiz based on article content"),
      questions: z.array(
        z.object({
          question: z.string().describe("Clear and concise question text"),
          type: z.enum(["multiple-choice", "true-false"]).describe("Type of question"),
          options: z.array(z.string()).optional().describe("4 answer options for multiple choice questions"),
          correct_answer: z.union([z.number(), z.boolean()]).describe("Correct answer index (0-3) for MC or true/false for TF"),
          explanation: z.string().describe("Brief explanation of why this answer is correct")
        })
      ).min(1).max(5)
    });

    this.outputParser = StructuredOutputParser.fromZodSchema(this.quizSchema);
  }

  async generateQuiz(articleContent, options = {}) {
    const {
      numQuestions = 3,
      difficulty = 'medium',
      questionTypes = ['multiple-choice']
    } = options;

    if (this.tokenUsage.used >= this.tokenUsage.limit) {
      throw new Error(`Daily token limit (${this.tokenUsage.limit}) reached. Please try again tomorrow.`);
    }

    const cacheKey = this.createCacheKey(articleContent, options);
    const cached = this.cache.get(cacheKey);
    if (cached) {
      console.log('Returning cached quiz');
      return cached;
    }

    try {
      console.log('Generating new quiz with LangChain...');
      
      const promptTemplate = PromptTemplate.fromTemplate(`
You are an expert educator creating high-quality quiz questions. Create a quiz based on this article content.

ARTICLE CONTENT:
{article}

REQUIREMENTS:
- Create exactly {numQuestions} questions
- Difficulty: {difficulty} level
- Question types: {questionTypes}
- For multiple choice: provide exactly 4 options, mark correct answer with index (0-3)
- For true/false: provide clear statement with boolean answer
- Focus on key facts, main ideas, and important details from the article
- Questions should test comprehension, not just memorization
- Provide clear explanations for each answer

{format_instructions}

Create diverse, engaging questions that thoroughly test understanding of the article content.
`);

      const processedContent = this.truncateContent(articleContent, 600);
      
      const formattedPrompt = await promptTemplate.format({
        article: processedContent,
        numQuestions,
        difficulty,
        questionTypes: questionTypes.join(', '),
        format_instructions: this.outputParser.getFormatInstructions()
      });

      const response = await this.llm.invoke(formattedPrompt);
      
      const quiz = await this.outputParser.parse(response.content);

      this.updateTokenUsage(response);

      const processedQuiz = this.processQuizOutput(quiz, questionTypes);
      
      this.cache.set(cacheKey, processedQuiz);
      
      console.log(`Quiz generated successfully with ${processedQuiz.questions.length} questions`);
      return processedQuiz;

    } catch (error) {
      console.error('LangChain Quiz Generation Error:', error);
      
      if (error.message.includes('Failed to parse')) {
        console.log('Attempting fallback quiz generation...');
        return this.generateFallbackQuiz(articleContent, options);
      }
      
      throw new Error(`Quiz generation failed: ${error.message}`);
    }
  }

  processQuizOutput(quiz, questionTypes) {
    return {
      title: quiz.title || "Quiz Based on Article",
      questions: quiz.questions.map((q, index) => {
        const processedQuestion = {
          id: index + 1,
          type: q.type,
          question: q.question,
          explanation: q.explanation || "Refer to the article for details."
        };

        if (q.type === 'multiple-choice') {
          processedQuestion.options = q.options || [];
          processedQuestion.correct_answer = typeof q.correct_answer === 'number' ? q.correct_answer : 0;
          
          if (processedQuestion.options.length !== 4) {
            processedQuestion.options = ['Option A', 'Option B', 'Option C', 'Option D'];
            processedQuestion.correct_answer = 0;
          }
        } else if (q.type === 'true-false') {
          processedQuestion.correct_answer = typeof q.correct_answer === 'boolean' ? q.correct_answer : true;
        }

        return processedQuestion;
      })
    };
  }

  generateFallbackQuiz(content, options) {
    const { numQuestions = 3 } = options;
    
    return {
      title: "Generated Quiz",
      questions: Array.from({ length: Math.min(numQuestions, 3) }, (_, i) => ({
        id: i + 1,
        type: "multiple-choice",
        question: `Based on the article, what is a key point discussed in the content?`,
        options: [
          "Main topic from the article",
          "Secondary information",
          "Background context",
          "Supporting details"
        ],
        correct_answer: 0,
        explanation: "Please refer to the article content for the correct answer."
      }))
    };
  }

  truncateContent(content, maxWords) {
    const words = content.split(' ');
    if (words.length <= maxWords) return content;
    
    const start = Math.floor(maxWords * 0.4);
    const middle = Math.floor(maxWords * 0.3);
    const end = Math.floor(maxWords * 0.3);
    
    const firstPart = words.slice(0, start).join(' ');
    const middlePart = words.slice(Math.floor(words.length * 0.4), Math.floor(words.length * 0.4) + middle).join(' ');
    const lastPart = words.slice(-end).join(' ');
    
    return `${firstPart}... ${middlePart}... ${lastPart}`;
  }

  updateTokenUsage(response) {
    const estimatedTokens = response.content ? response.content.length / 4 : 300;
    this.tokenUsage.used += estimatedTokens;
    this.tokenUsage.dailyRequests += 1;
    
    console.log(`Token usage: ${this.tokenUsage.used}/${this.tokenUsage.limit} (Request #${this.tokenUsage.dailyRequests})`);
  }

  createCacheKey(content, options) {
    const contentHash = Buffer.from(content.substring(0, 200)).toString('base64').substring(0, 20);
    const optionsHash = Buffer.from(JSON.stringify(options)).toString('base64').substring(0, 10);
    return `quiz_${contentHash}_${optionsHash}`;
  }

  getTokenUsage() {
    return {
      ...this.tokenUsage,
      percentage: Math.round((this.tokenUsage.used / this.tokenUsage.limit) * 100)
    };
  }

  resetTokenUsage() {
    this.tokenUsage.used = 0;
    this.tokenUsage.dailyRequests = 0;
    this.tokenUsage.resetDate = new Date();
    console.log('Token usage reset');
  }

  clearCache() {
    this.cache.flushAll();
    console.log('Cache cleared');
  }
}

module.exports = new LangChainQuizService();