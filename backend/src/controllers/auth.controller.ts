import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import { IUser, User } from '../models/User';
import { signToken } from '../utils/jwt';
import { ApiError } from '../middleware/errorHandler';

const BCRYPT_ROUNDS = 12;

const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(128),
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

function publicUser(user: IUser) {
  return { id: user.id, name: user.name, email: user.email };
}

export async function register(req: Request, res: Response): Promise<void> {
  const { name, email, password } = registerSchema.parse(req.body);

  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const user = await User.create({ name, email, passwordHash });

  res.status(201).json({ token: signToken(user.id), user: publicUser(user) });
}

export async function login(req: Request, res: Response): Promise<void> {
  const { email, password } = loginSchema.parse(req.body);

  const user = await User.findOne({ email: email.toLowerCase() });
  // Compare against a constant hash when the user is unknown so response
  // timing does not reveal which emails are registered.
  const passwordMatches = user
    ? await bcrypt.compare(password, user.passwordHash)
    : await bcrypt.compare(password, '$2b$12$C6UzMDM.H6dfI/f/IKcEeO7ZUr5nOmegqXvB4kGQVYyPGSY0eGm3S').then(() => false);

  if (!user || !passwordMatches) {
    throw new ApiError(401, 'Invalid email or password');
  }

  res.json({ token: signToken(user.id), user: publicUser(user) });
}

export async function me(req: Request, res: Response): Promise<void> {
  const user = await User.findById(req.userId);
  if (!user) {
    throw new ApiError(401, 'Account no longer exists');
  }
  res.json({ user: publicUser(user) });
}
