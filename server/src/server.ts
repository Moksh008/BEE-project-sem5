import dotenv from 'dotenv';
// Load environment variables from .env file into process.env
dotenv.config();

import express, { Request, Response } from 'express';
import cors from 'cors';
import { connectDB } from './config/db.js';
import { seedQuestionBank } from './config/seed.js';
import { initFirebase } from './config/firebase.js';
import { getActiveEmailProvider, isEmailConfigured } from './services/emailService.js';
import authRoutes from './routes/authRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import quizRoutes from './routes/quizRoutes.js';
import leaderboardRoutes from './routes/leaderboardRoutes.js';
import aiRoutes from './routes/aiRoutes.js';

const app = express();
const PORT = process.env.PORT || 5000;

// Initialize Database & Firebase Admin SDK Services, then seed the question bank
initFirebase();
connectDB().then((connected: boolean) => {
  if (connected) {
    void seedQuestionBank();
  }
});

// Configure CORS for both local development and deployed frontend origins
const allowedOrigins = (process.env.CLIENT_URL || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins.length > 0 ? allowedOrigins : true,
    credentials: true,
  })
);
app.use(express.json({ limit: '10mb' }));

// Register Modular REST API Routes
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/quizzes', quizRoutes);
app.use('/api/leaderboard', leaderboardRoutes);
app.use('/api/ai', aiRoutes);

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    service: 'bee-pro-backend',
    timestamp: new Date().toISOString(),
    emailConfigured: isEmailConfigured(),
    emailProvider: getActiveEmailProvider(),
    features: [
      'mongodb-atlas',
      'jwt-email-otp-auth',
      'admin-user-management',
      'quiz-engine',
      'leaderboard',
      'groq-ai-generator',
    ],
  });
});

app.listen(PORT, () => {
  console.log(`🚀 QuizMaster Backend running on port ${PORT}`);
});
