import { Router } from 'express';
import { requireAdmin, AuthenticatedAdminRequest } from '../middleware/auth.js';

const router = Router();

router.get('/admin-session', requireAdmin, (req: AuthenticatedAdminRequest, res): void => {
  res.json({ success: true, valid: true, email: req.admin?.email });
});

export default router;
