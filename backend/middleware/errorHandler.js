const errorHandler = (err, req, res, next) => {
  console.error('Global Error Handler:', {
    message: err.message,
    stack: process.env.NODE_ENV === 'development' ? err.stack : undefined,
    url: req.originalUrl,
    method: req.method,
    timestamp: new Date().toISOString()
  });

  let error = {
    success: false,
    error: 'INTERNAL_SERVER_ERROR',
    message: 'Something went wrong on our end',
    timestamp: new Date().toISOString()
  };

  if (err.name === 'ValidationError') {
    error.error = 'VALIDATION_ERROR';
    error.message = 'Invalid input data';
    error.details = err.details;
    return res.status(400).json(error);
  }

  if (err.message.includes('ENOTFOUND') || err.message.includes('ECONNREFUSED')) {
    error.error = 'NETWORK_ERROR';
    error.message = 'Unable to connect to the website';
    return res.status(408).json(error);
  }

  if (err.message.includes('timeout')) {
    error.error = 'TIMEOUT_ERROR';
    error.message = 'Request timed out';
    return res.status(408).json(error);
  }

  if (err.message.includes('token limit')) {
    error.error = 'TOKEN_LIMIT_EXCEEDED';
    error.message = err.message;
    return res.status(429).json(error);
  }

  if (process.env.NODE_ENV === 'development') {
    error.message = err.message;
    error.stack = err.stack;
  }

  res.status(500).json(error);
};

module.exports = errorHandler;