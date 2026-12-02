import { Router } from 'express';
import { getProfile, updateProfile, getAllUsers, deleteMyAccount } from '../controllers/user.controller';
import { authenticate, authorizeAdmin } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticate);

router.get('/profile', getProfile);
router.put('/profile', updateProfile);
router.post('/profile', updateProfile);
router.delete('/account', deleteMyAccount);
router.post('/delete-account', deleteMyAccount);

// Admin routes
router.get('/', authorizeAdmin, getAllUsers);

export default router;
