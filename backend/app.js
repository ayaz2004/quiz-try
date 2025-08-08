require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const quizRoutes = require('./routes/quiz');
const errorHandler = require('./middleware/errorHandler');

const app = express();
const PORT = process.env.PORT || 3000;

const globalLimiter = rateLimit({
    windowMs: 15*60*1000,
    max: 50,
    message: 'Too many requests, Please try again later.',
    standardHeaders: true,
    legacyHeaders: false
});

app.use(helmet());

app.use(cors({
    origin: 'http://localhost:3000',
    credentials: true
}));

app.use(globalLimiter);
app.use(express.json({ limit: '2mb'}));
app.use(express.urlencoded({ extended: true }));

app.use((req, res, next) => {
    console.log(`${new Date().toISOString} - ${req.method} ${req.path}`);
    next();
}) 

app.use('/api/quiz', quizRoutes);

app.use('*', (req, res) => {
    res.status(404).json({
        error: 'Route not found',
        message: `Cannot ${req.method} ${req.originalUrl}`
    });
});

app.use(errorHandler);

app.listen(PORT, () => {
    console.log(`Backend is running on port ${PORT}`);
})

module.exports = app;