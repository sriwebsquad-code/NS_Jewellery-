"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.authorizeAdmin = exports.authenticate = void 0;
const jwt_1 = require("../utils/jwt");
const firebase_1 = require("../config/firebase");
const authenticate = async (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ success: false, message: 'Unauthorized - No token provided' });
    }
    const token = authHeader.split(' ')[1];
    if (!token) {
        return res.status(401).json({ success: false, message: 'Unauthorized - Token missing' });
    }
    const decoded = (0, jwt_1.verifyToken)(token);
    if (!decoded) {
        return res.status(401).json({ success: false, message: 'Unauthorized - Invalid or expired token' });
    }
    if (decoded.role === 'CUSTOMER' && decoded.userId && decoded.userId !== 'demo-user-id') {
        try {
            const userDoc = await firebase_1.db.collection('users').doc(decoded.userId).get();
            if (!userDoc.exists) {
                return res.status(401).json({ success: false, message: 'Unauthorized - Account has been deleted' });
            }
        }
        catch (error) {
            return res.status(500).json({ success: false, message: 'Failed to verify user session' });
        }
    }
    req.user = decoded;
    next();
};
exports.authenticate = authenticate;
const authorizeAdmin = (req, res, next) => {
    if (req.user && req.user.role === 'ADMIN') {
        next();
    }
    else {
        res.status(403).json({ success: false, message: 'Forbidden - Admin access required' });
    }
};
exports.authorizeAdmin = authorizeAdmin;
//# sourceMappingURL=auth.middleware.js.map