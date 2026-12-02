import { Request, Response, NextFunction } from 'express';
import { verifyToken, JwtPayload } from '../utils/jwt';
import { db } from '../config/firebase';

// Extend Express Request interface to include user payload
declare global {
  namespace Express {
    interface Request {
      user?: JwtPayload;
    }
  }
}

export const authenticate = async (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, message: 'Unauthorized - No token provided' });
  }

  const token = authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ success: false, message: 'Unauthorized - Token missing' });
  }

  const decoded = verifyToken(token);

  if (!decoded) {
    return res.status(401).json({ success: false, message: 'Unauthorized - Invalid or expired token' });
  }

  if (decoded.role === 'CUSTOMER' && decoded.userId && decoded.userId !== 'demo-user-id') {
    try {
      const userDoc = await db.collection('users').doc(decoded.userId).get();
      if (!userDoc.exists) {
        return res.status(401).json({ success: false, message: 'Unauthorized - Account has been deleted' });
      }
    } catch (error) {
      return res.status(500).json({ success: false, message: 'Failed to verify user session' });
    }
  }

  req.user = decoded;
  next();
};

export const authorizeAdmin = (req: Request, res: Response, next: NextFunction) => {
  if (req.user && req.user.role === 'ADMIN') {
    next();
  } else {
    res.status(403).json({ success: false, message: 'Forbidden - Admin access required' });
  }
};
