"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.adminResetPassword = exports.adminGoogleLogin = exports.adminLogin = exports.verifyOtpOnly = exports.sendEmailOTP = exports.resetMpin = exports.verifyMpinResetOtp = exports.requestMpinReset = exports.loginWithMPIN = exports.createMPIN = exports.verifyOTP = exports.sendOTP = void 0;
const firebase_1 = require("../config/firebase");
const jwt_1 = require("../utils/jwt");
const bcrypt_1 = __importDefault(require("bcrypt"));
const whatsapp_service_1 = require("../services/whatsapp.service");
const sms_service_1 = require("../services/sms.service");
const nodemailer_1 = __importDefault(require("nodemailer"));
const counter_1 = require("../utils/counter");
const google_auth_library_1 = require("google-auth-library");
// Nodemailer configuration
const transporter = nodemailer_1.default.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.GMAIL_USER,
        pass: process.env.GMAIL_APP_PASSWORD,
    },
});
// In-memory store for OTPs (In production, use Redis or Firestore)
const otpStore = new Map();
const sendOTP = async (req, res) => {
    try {
        const { phone } = req.body;
        if (!phone) {
            return res.status(400).json({ success: false, message: 'Phone number is required' });
        }
        // Clean phone number (remove +91 if present)
        const cleanPhone = phone.replace('+91', '');
        // Generate 6 digit OTP
        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes expiry
        // Store in memory
        otpStore.set(cleanPhone, { otp, expiresAt });
        // Use SMS Service (handles DLT and generic fallback)
        // Fire and forget to make the API response instantaneous
        console.log(`[AUTH DEBUG] Triggering SMS service to send OTP to ${cleanPhone}`);
        sms_service_1.smsService.sendLoginOtp(phone, otp).catch(err => console.error('SMS Send Error:', err));
        res.status(200).json({ success: true, message: 'OTP sent successfully' });
    }
    catch (error) {
        console.error('Send OTP Error:', error);
        res.status(500).json({ success: false, message: 'Failed to send OTP' });
    }
};
exports.sendOTP = sendOTP;
const verifyOTP = async (req, res) => {
    try {
        const { phone, otp } = req.body;
        if (!phone || !otp) {
            return res.status(400).json({ success: false, message: 'Phone and OTP are required' });
        }
        const cleanPhone = phone.replace('+91', '');
        let phoneNumber = `+91${cleanPhone}`;
        // Demo account bypass (for App Store Review / Demo) - purely in-memory, never creates or touches database records
        if (cleanPhone === '9876543210' && otp === '123456') {
            const demoUser = {
                id: 'demo-user-id',
                customId: 'NSMJTEST',
                phone: '+919876543210',
                name: 'Demo Account',
                role: 'DEMO',
                isDemo: true,
                kycStatus: 'VERIFIED',
                panStatus: 'VERIFIED',
                hasMpin: true,
                isNewUser: false
            };
            const token = (0, jwt_1.generateToken)({ userId: demoUser.id, role: demoUser.role });
            return res.status(200).json({
                success: true,
                data: {
                    token,
                    user: demoUser
                }
            });
        }
        const storedData = otpStore.get(cleanPhone);
        if (!storedData) {
            return res.status(400).json({ success: false, message: 'Invalid or expired OTP' });
        }
        if (new Date() > storedData.expiresAt) {
            otpStore.delete(cleanPhone);
            return res.status(400).json({ success: false, message: 'OTP has expired' });
        }
        if (storedData.otp !== otp) {
            return res.status(400).json({ success: false, message: 'Incorrect OTP' });
        }
        // OTP verified! Clean it up.
        otpStore.delete(cleanPhone);
        // Check if user exists in database
        const usersRef = firebase_1.db.collection('users');
        const snapshot = await usersRef.where('phone', '==', phoneNumber).limit(1).get();
        let user = null;
        let isNewUser = false;
        if (snapshot.empty) {
            const newUserRef = usersRef.doc();
            const customId = await (0, counter_1.getNextSequence)('customer_id', 'NSMJCUD');
            user = {
                id: newUserRef.id,
                customId,
                phone: phoneNumber,
                role: 'CUSTOMER',
                kycStatus: 'PENDING',
                createdAt: new Date().toISOString()
            };
            await newUserRef.set(user);
            isNewUser = true;
            // Fire and forget WhatsApp Welcome Message
            whatsapp_service_1.whatsappService.sendWelcomeMessage(phoneNumber).catch(err => {
                console.error('Failed to send WhatsApp welcome message:', err);
            });
        }
        else {
            const doc = snapshot.docs[0];
            user = { id: doc.id, ...doc.data() };
        }
        // Generate custom backend JWT token
        const token = (0, jwt_1.generateToken)({ userId: user.id, role: user.role });
        const safeUser = { ...user };
        delete safeUser.mpin;
        res.status(200).json({
            success: true,
            data: {
                token,
                user: {
                    ...safeUser,
                    isNewUser
                }
            }
        });
    }
    catch (error) {
        console.error('OTP Verification Error:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
};
exports.verifyOTP = verifyOTP;
const createMPIN = async (req, res) => {
    try {
        const userId = req.user?.userId;
        const { mpin } = req.body;
        if (!userId)
            return res.status(401).json({ success: false, message: 'Unauthorized' });
        if (userId === 'demo-user-id') {
            return res.status(200).json({ success: true, message: 'MPIN created successfully' });
        }
        if (!mpin || mpin.length !== 4) {
            return res.status(400).json({ success: false, message: '4-digit MPIN is required' });
        }
        const hashedMpin = await bcrypt_1.default.hash(mpin, 10);
        await firebase_1.db.collection('users').doc(userId).update({ mpin: hashedMpin });
        res.status(200).json({ success: true, message: 'MPIN created successfully' });
    }
    catch (error) {
        console.error('Create MPIN Error:', error);
        res.status(500).json({ success: false, message: 'Failed to create MPIN', error: error.message });
    }
};
exports.createMPIN = createMPIN;
const loginWithMPIN = async (req, res) => {
    try {
        const { phone, mpin } = req.body;
        if (!phone || !mpin) {
            return res.status(400).json({ success: false, message: 'Phone and MPIN are required' });
        }
        const cleanPhone = phone.replace('+91', '');
        if (cleanPhone === '9876543210') {
            const demoUser = {
                id: 'demo-user-id',
                customId: 'NSMJTEST',
                phone: '+919876543210',
                name: 'Demo Account',
                role: 'DEMO',
                isDemo: true,
                kycStatus: 'VERIFIED',
                panStatus: 'VERIFIED',
                hasMpin: true,
                isNewUser: false
            };
            const token = (0, jwt_1.generateToken)({ userId: demoUser.id, role: demoUser.role });
            return res.status(200).json({
                success: true,
                data: {
                    token,
                    user: demoUser
                }
            });
        }
        const snapshot = await firebase_1.db.collection('users').where('phone', '==', phone).limit(1).get();
        if (snapshot.empty) {
            return res.status(401).json({ success: false, message: 'Invalid credentials' });
        }
        const doc = snapshot.docs[0];
        const user = { id: doc.id, ...doc.data() };
        if (!user.mpin) {
            return res.status(401).json({ success: false, message: 'MPIN not set' });
        }
        const isMatch = await bcrypt_1.default.compare(mpin, user.mpin);
        if (!isMatch) {
            return res.status(401).json({ success: false, message: 'Invalid MPIN' });
        }
        const token = (0, jwt_1.generateToken)({ userId: user.id, role: user.role });
        const safeUser = { ...user };
        delete safeUser.mpin;
        res.status(200).json({
            success: true,
            data: {
                token,
                user: safeUser
            }
        });
    }
    catch (error) {
        console.error('MPIN Login Error:', error);
        res.status(500).json({ success: false, message: 'Failed to login', error: error.message });
    }
};
exports.loginWithMPIN = loginWithMPIN;
const requestMpinReset = async (req, res) => {
    try {
        const { phone } = req.body;
        if (!phone)
            return res.status(400).json({ success: false, message: 'Phone number is required' });
        const cleanPhone = phone.replace('+91', '');
        const phoneNumber = `+91${cleanPhone}`;
        const snapshot = await firebase_1.db.collection('users').where('phone', '==', phoneNumber).limit(1).get();
        if (snapshot.empty) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }
        // Generate a 4-digit OTP
        const otp = Math.floor(1000 + Math.random() * 9000).toString();
        const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 mins
        otpStore.set(cleanPhone, { otp, expiresAt });
        // Send SMS via SMS Service
        await sms_service_1.smsService.sendMpinResetOtp(cleanPhone, otp);
        // Simulate sending OTP to email
        console.log(`\n\n--- OTP NOTIFICATION ---`);
        console.log(`To: ${phone}`);
        console.log(`Message: Your OTP to reset MPIN for NS MAHAVEER JEWELLERY is ${otp}. Valid for 10 minutes.`);
        console.log(`------------------------\n\n`);
        res.status(200).json({ success: true, message: 'OTP sent successfully' });
    }
    catch (error) {
        res.status(500).json({ success: false, message: 'Failed to request reset', error: error.message });
    }
};
exports.requestMpinReset = requestMpinReset;
const verifyMpinResetOtp = async (req, res) => {
    try {
        const { phone, otp } = req.body;
        if (!phone || !otp)
            return res.status(400).json({ success: false, message: 'Phone and OTP required' });
        const cleanPhone = phone.replace('+91', '');
        const storedData = otpStore.get(cleanPhone);
        if (!storedData) {
            return res.status(400).json({ success: false, message: 'Invalid or expired OTP' });
        }
        if (new Date() > storedData.expiresAt) {
            otpStore.delete(cleanPhone);
            return res.status(400).json({ success: false, message: 'OTP expired' });
        }
        if (storedData.otp !== otp) {
            return res.status(400).json({ success: false, message: 'Incorrect OTP' });
        }
        // Generate a temporary reset token
        const resetToken = (0, jwt_1.generateToken)({ userId: cleanPhone, role: 'reset' });
        otpStore.delete(cleanPhone); // Clear OTP
        res.status(200).json({ success: true, message: 'OTP verified', data: { resetToken } });
    }
    catch (error) {
        res.status(500).json({ success: false, message: 'Failed to verify OTP', error: error.message });
    }
};
exports.verifyMpinResetOtp = verifyMpinResetOtp;
const resetMpin = async (req, res) => {
    try {
        const { phone, resetToken, otp, newMpin } = req.body;
        if (!phone || !newMpin || (!resetToken && !otp)) {
            return res.status(400).json({ success: false, message: 'Missing required fields' });
        }
        const cleanPhone = phone.replace('+91', '');
        const phoneNumber = `+91${cleanPhone}`;
        if (otp) {
            // Verify OTP inline
            const storedData = otpStore.get(cleanPhone);
            if (!storedData) {
                return res.status(400).json({ success: false, message: 'Invalid or expired OTP' });
            }
            if (new Date() > storedData.expiresAt) {
                otpStore.delete(cleanPhone);
                return res.status(400).json({ success: false, message: 'OTP expired' });
            }
            if (storedData.otp !== otp) {
                return res.status(400).json({ success: false, message: 'Incorrect OTP' });
            }
            otpStore.delete(cleanPhone); // Clear OTP
        }
        else if (resetToken) {
            // Verify reset token (in a real app, you'd decode and verify the JWT)
            if (!resetToken) {
                return res.status(401).json({ success: false, message: 'Invalid reset token' });
            }
        }
        const snapshot = await firebase_1.db.collection('users').where('phone', '==', phoneNumber).limit(1).get();
        if (snapshot.empty) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }
        const hashedMpin = await bcrypt_1.default.hash(newMpin, 10);
        await firebase_1.db.collection('users').doc(snapshot.docs[0].id).update({ mpin: hashedMpin });
        res.status(200).json({ success: true, message: 'MPIN reset successfully' });
    }
    catch (error) {
        res.status(500).json({ success: false, message: 'Failed to reset MPIN', error: error.message });
    }
};
exports.resetMpin = resetMpin;
const sendEmailOTP = async (req, res) => {
    try {
        const { email } = req.body;
        if (!email) {
            return res.status(400).json({ success: false, message: 'Email is required' });
        }
        const cleanEmail = email.toLowerCase().trim();
        // Generate 6 digit OTP
        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes expiry
        // Store in memory using email as key
        otpStore.set(cleanEmail, { otp, expiresAt });
        const mailOptions = {
            from: process.env.GMAIL_USER,
            to: cleanEmail,
            subject: 'NS Mahaveer Jewellery - Admin Verification',
            text: `Your Admin Password Reset OTP is ${otp}. It is valid for 10 minutes. Do not share this code.`,
            html: `
        <div style="font-family: Arial, sans-serif; padding: 20px; color: #333;">
          <h2 style="color: #6a0d2f;">NS Mahaveer Jewellery</h2>
          <p>You requested to verify your identity for Admin Access.</p>
          <div style="margin: 20px 0; padding: 15px; background: #f9f9f9; border-radius: 8px; display: inline-block;">
            <p style="margin: 0; font-size: 14px; color: #666;">Your Verification Code:</p>
            <h1 style="margin: 5px 0 0 0; letter-spacing: 5px; color: #333;">${otp}</h1>
          </div>
          <p style="font-size: 12px; color: #999;">This code will expire in 10 minutes. If you did not request this, please ignore this email.</p>
        </div>
      `
        };
        if (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) {
            await transporter.sendMail(mailOptions);
        }
        else {
            console.log(`[DEV ONLY] Email OTP for ${cleanEmail} is ${otp}`);
        }
        res.status(200).json({ success: true, message: 'OTP sent successfully to email' });
    }
    catch (error) {
        console.error('Send Email OTP Error:', error);
        res.status(500).json({ success: false, message: 'Failed to send Email OTP' });
    }
};
exports.sendEmailOTP = sendEmailOTP;
const verifyOtpOnly = async (req, res) => {
    try {
        const { phone, email, otp } = req.body;
        if ((!phone && !email) || !otp) {
            return res.status(400).json({ success: false, message: 'Phone or Email, and OTP are required' });
        }
        const identifier = phone ? phone.replace('+91', '') : email.toLowerCase().trim();
        // Demo account bypass
        if (identifier === '9876543210' && otp === '123456') {
            return res.status(200).json({ success: true, message: 'OTP verified' });
        }
        const storedData = otpStore.get(identifier);
        if (!storedData) {
            return res.status(400).json({ success: false, message: 'Invalid or expired OTP' });
        }
        if (new Date() > storedData.expiresAt) {
            otpStore.delete(identifier);
            return res.status(400).json({ success: false, message: 'OTP has expired' });
        }
        if (storedData.otp !== otp) {
            return res.status(400).json({ success: false, message: 'Incorrect OTP' });
        }
        // OTP is valid! Do not create a user, just return success.
        otpStore.delete(identifier);
        res.status(200).json({ success: true, message: 'OTP verified successfully' });
    }
    catch (error) {
        console.error('Verify OTP Only Error:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
};
exports.verifyOtpOnly = verifyOtpOnly;
const adminLogin = async (req, res) => {
    try {
        const { adminId, password } = req.body;
        if (!adminId || !password) {
            return res.status(400).json({ success: false, message: 'Admin ID and password are required' });
        }
        if (adminId !== 'NS_Mahaveer_Jewellery_RN') {
            return res.status(401).json({ success: false, message: 'Incorrect Admin ID' });
        }
        // Check against master password first (fallback from ENV or hardcoded)
        const masterPassword = process.env.ADMIN_MASTER_PASSWORD || 'NSMJCUD@123';
        if (password === masterPassword) {
            const token = (0, jwt_1.generateToken)({ userId: 'admin', role: 'ADMIN' });
            return res.status(200).json({
                success: true,
                data: {
                    token,
                    user: { id: '1', name: 'NS Admin', phone: '0000000000', role: 'ADMIN' }
                }
            });
        }
        // Check Firebase for updated password
        const adminRef = firebase_1.db.collection('settings').doc('adminAuth');
        const doc = await adminRef.get();
        if (doc.exists) {
            const data = doc.data();
            if (data?.hashedPassword) {
                const isMatch = await bcrypt_1.default.compare(password, data.hashedPassword);
                if (isMatch) {
                    const token = (0, jwt_1.generateToken)({ userId: 'admin', role: 'ADMIN' });
                    return res.status(200).json({
                        success: true,
                        data: {
                            token,
                            user: { id: '1', name: 'NS Admin', phone: '0000000000', role: 'ADMIN' }
                        }
                    });
                }
            }
        }
        return res.status(401).json({ success: false, message: 'Incorrect Password' });
    }
    catch (error) {
        console.error('Admin Login Error:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
};
exports.adminLogin = adminLogin;
const googleClient = new google_auth_library_1.OAuth2Client();
const adminGoogleLogin = async (req, res) => {
    try {
        const { idToken } = req.body;
        if (!idToken) {
            return res.status(400).json({ success: false, message: 'Google ID token is required' });
        }
        // Verify the Google ID token
        const ticket = await googleClient.verifyIdToken({
            idToken,
            // audience: process.env.GOOGLE_CLIENT_ID // Optional: restrict to specific client ID
        });
        const payload = ticket.getPayload();
        if (!payload || !payload.email) {
            return res.status(401).json({ success: false, message: 'Invalid Google token' });
        }
        const email = payload.email.toLowerCase();
        // Check against authorized emails
        const authorizedEmails = [
            (process.env.ADMIN_EMAIL_1 || '').toLowerCase(),
            (process.env.ADMIN_EMAIL_2 || '').toLowerCase(),
            (process.env.ADMIN_EMAIL_3 || '').toLowerCase()
        ].filter(e => e !== '');
        if (!authorizedEmails.includes(email)) {
            return res.status(403).json({
                success: false,
                message: 'Access Denied. This Google account is not authorized.'
            });
        }
        // Generate Admin JWT
        const token = (0, jwt_1.generateToken)({ userId: email, role: 'ADMIN' });
        return res.status(200).json({
            success: true,
            data: {
                token,
                user: { id: email, name: payload.name || 'Admin', email, role: 'ADMIN' }
            }
        });
    }
    catch (error) {
        console.error('Admin Google Login Error:', error);
        res.status(401).json({ success: false, message: 'Google authentication failed', error: error.message });
    }
};
exports.adminGoogleLogin = adminGoogleLogin;
const adminResetPassword = async (req, res) => {
    try {
        const { newPassword } = req.body;
        if (!newPassword || newPassword.length < 6) {
            return res.status(400).json({ success: false, message: 'Password must be at least 6 characters long' });
        }
        const hashedPassword = await bcrypt_1.default.hash(newPassword, 10);
        const adminRef = firebase_1.db.collection('settings').doc('adminAuth');
        await adminRef.set({
            hashedPassword,
            updatedAt: new Date().toISOString()
        }, { merge: true });
        res.status(200).json({ success: true, message: 'Admin password reset successfully' });
    }
    catch (error) {
        console.error('Admin Reset Password Error:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
};
exports.adminResetPassword = adminResetPassword;
//# sourceMappingURL=auth.controller.js.map