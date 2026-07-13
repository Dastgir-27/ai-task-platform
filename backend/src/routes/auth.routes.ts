import { Router } from 'express';
import { asyncHandler } from '../middleware/errorHandler';
import { requireAuth } from '../middleware/auth';
import { authLimiter } from '../middleware/rateLimit';
import { login, me, register } from '../controllers/auth.controller';

export const authRoutes = Router();

authRoutes.post('/register', authLimiter, asyncHandler(register));
authRoutes.post('/login', authLimiter, asyncHandler(login));
authRoutes.get('/me', requireAuth, asyncHandler(me));
