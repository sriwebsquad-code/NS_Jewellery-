"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getDeletedAccountDetails = exports.getDeletedAccounts = exports.deleteCustomer = exports.verifyAdminPassword = exports.verifyTransaction = exports.getTransactions = exports.getDashboardStats = void 0;
const firebase_1 = require("../config/firebase");
const sms_service_1 = require("../services/sms.service");
const accountArchive_service_1 = require("../services/accountArchive.service");
const getDashboardStats = async (req, res) => {
    try {
        const usersSnapshot = await firebase_1.db.collection('users').get();
        let totalUsers = 0;
        usersSnapshot.forEach(doc => {
            const data = doc.data();
            const phone = (data.phone || '').replace('+91', '').trim();
            if (data.role !== 'ADMIN' && data.role !== 'DEMO' && !data.isDemo && phone !== '9876543210' && data.email !== 'test@example.com') {
                totalUsers++;
            }
        });
        const plansSnapshot = await firebase_1.db.collection('userPlans').where('status', '==', 'ACTIVE').get();
        const activePlans = plansSnapshot.size;
        let plansBreakdown = {
            goldValue: 0,
            silverValue: 0,
            goldWeight: 0,
            silverWeight: 0
        };
        const allPlansSnapshot = await firebase_1.db.collection('plans').get();
        const plansMap = {};
        allPlansSnapshot.forEach(doc => {
            plansMap[doc.id] = doc.data();
        });
        plansSnapshot.forEach(doc => {
            const p = doc.data();
            const planInfo = plansMap[p.planId];
            if (planInfo) {
                if (planInfo.metalType === 'GOLD') {
                    if (planInfo.schemeType === 'VALUE_BASED')
                        plansBreakdown.goldValue++;
                    else
                        plansBreakdown.goldWeight++;
                }
                else if (planInfo.metalType === 'SILVER') {
                    if (planInfo.schemeType === 'VALUE_BASED')
                        plansBreakdown.silverValue++;
                    else
                        plansBreakdown.silverWeight++;
                }
            }
        });
        const digitalBalancesSnapshot = await firebase_1.db.collection('digitalBalances').get();
        let totalGoldMembers = 0;
        let totalSilverMembers = 0;
        let totalGoldWeight = 0;
        let totalSilverWeight = 0;
        digitalBalancesSnapshot.forEach(doc => {
            const data = doc.data();
            if (data.goldBalance > 0) {
                totalGoldMembers++;
                totalGoldWeight += data.goldBalance;
            }
            if (data.silverBalance > 0) {
                totalSilverMembers++;
                totalSilverWeight += data.silverBalance;
            }
        });
        // Round to 4 decimal places to avoid floating point display errors
        totalGoldWeight = parseFloat(totalGoldWeight.toFixed(3));
        totalSilverWeight = parseFloat(totalSilverWeight.toFixed(3));
        const startOfMonth = new Date();
        startOfMonth.setDate(1);
        startOfMonth.setHours(0, 0, 0, 0);
        let monthlyRevenue = 0;
        let revenueBreakdown = {
            digiSilver: 0,
            digiGold: 0,
            goldValue: 0,
            silverValue: 0,
            goldWeight: 0,
            silverWeight: 0
        };
        const allUserPlansSnapshot = await firebase_1.db.collection('userPlans').get();
        const userPlansMap = {};
        allUserPlansSnapshot.forEach(doc => {
            userPlansMap[doc.id] = doc.data();
        });
        const installmentsSnapshot = await firebase_1.db.collection('installments')
            .where('status', '==', 'PAID')
            .get();
        installmentsSnapshot.forEach(doc => {
            const data = doc.data();
            if (data.paidAt && data.paidAt >= startOfMonth.toISOString()) {
                const amt = data.amount || 0;
                monthlyRevenue += amt;
                const uPlan = userPlansMap[data.userPlanId];
                if (uPlan) {
                    const planInfo = plansMap[uPlan.planId];
                    if (planInfo) {
                        if (planInfo.metalType === 'GOLD') {
                            if (planInfo.schemeType === 'VALUE_BASED')
                                revenueBreakdown.goldValue += amt;
                            else
                                revenueBreakdown.goldWeight += amt;
                        }
                        else if (planInfo.metalType === 'SILVER') {
                            if (planInfo.schemeType === 'VALUE_BASED')
                                revenueBreakdown.silverValue += amt;
                            else
                                revenueBreakdown.silverWeight += amt;
                        }
                    }
                }
            }
        });
        const digitalTxnsSnapshot = await firebase_1.db.collection('digitalTransactions')
            .where('status', '==', 'SUCCESS')
            .where('type', '==', 'BUY')
            .get();
        digitalTxnsSnapshot.forEach(doc => {
            const data = doc.data();
            if (data.createdAt && data.createdAt >= startOfMonth.toISOString()) {
                const amt = data.amount || 0;
                monthlyRevenue += amt;
                if (data.metalType === 'GOLD')
                    revenueBreakdown.digiGold += amt;
                else if (data.metalType === 'SILVER')
                    revenueBreakdown.digiSilver += amt;
            }
        });
        // Recent Actions - fetch from all 3 collections
        let recentActions = [];
        try {
            let recentDigi = { docs: [] };
            let recentInst = { docs: [] };
            let recentRedemptions = { docs: [] };
            try {
                recentDigi = await firebase_1.db.collection('digitalTransactions').orderBy('createdAt', 'desc').limit(20).get();
            }
            catch (e) {
                console.error('Error fetching digital txns for recent:', e);
            }
            try {
                recentInst = await firebase_1.db.collection('installments').orderBy('createdAt', 'desc').limit(20).get();
            }
            catch (e) {
                console.error('Error fetching installments for recent:', e);
            }
            try {
                recentRedemptions = await firebase_1.db.collection('userPlans').where('status', '==', 'REDEEMED').orderBy('updatedAt', 'desc').limit(20).get();
            }
            catch (e) {
                console.error('Error fetching redemptions for recent:', e);
            }
            const allRecent = [
                ...recentDigi.docs.map(d => ({ id: d.id, collection: 'digital', createdAt: d.data().createdAt, ...d.data() })),
                ...recentInst.docs.map(d => ({ id: d.id, collection: 'installment', createdAt: d.data().createdAt, ...d.data() })),
                ...recentRedemptions.docs.map(d => ({ id: d.id, collection: 'redemption', createdAt: d.data().updatedAt || d.data().createdAt, ...d.data() }))
            ]
                .filter((a) => a.createdAt)
                .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
                .slice(0, 15);
            const actionsPromises = allRecent.map(async (data) => {
                let userName = 'Unknown';
                let userPhone = '';
                if (data.userId) {
                    const userDoc = await firebase_1.db.collection('users').doc(data.userId).get();
                    if (userDoc.exists) {
                        userName = userDoc.data()?.name || data.userId.substring(0, 4);
                        userPhone = userDoc.data()?.phone || '';
                    }
                }
                let title = '';
                if (data.collection === 'digital') {
                    title = `${data.type} ${data.metalType}`;
                }
                else if (data.collection === 'installment') {
                    title = `SCHEME INSTALLMENT`;
                    if (data.userPlanId && userPlansMap[data.userPlanId]) {
                        const planInfo = plansMap[userPlansMap[data.userPlanId].planId];
                        if (planInfo)
                            title = `INSTALLMENT - ${planInfo.name || 'Scheme'}`;
                    }
                }
                else if (data.collection === 'redemption') {
                    title = `REDEEM SCHEME`;
                    if (data.planId) {
                        const planInfo = plansMap[data.planId];
                        if (planInfo)
                            title = `REDEEM - ${planInfo.name || 'Scheme'}`;
                    }
                }
                return {
                    id: data.id,
                    title,
                    time: data.createdAt,
                    user: userName,
                    userPhone,
                    route: '/admin/transactions'
                };
            });
            recentActions = await Promise.all(actionsPromises);
        }
        catch (e) {
            console.log('Error fetching recent actions:', e);
        }
        // Build date-wise daily chart data for Digi Gold & Digi Silver (last 30 days)
        const today = new Date();
        const start30 = new Date();
        start30.setDate(today.getDate() - 29);
        start30.setHours(0, 0, 0, 0);
        const dailyMap = {};
        for (let i = 0; i < 30; i++) {
            const d = new Date(start30);
            d.setDate(start30.getDate() + i);
            const key = d.toISOString().slice(0, 10);
            dailyMap[key] = { date: key, gold: 0, silver: 0 };
        }
        const allDigiTxns = await firebase_1.db.collection('digitalTransactions')
            .where('type', '==', 'BUY')
            .where('status', '==', 'SUCCESS')
            .get();
        allDigiTxns.forEach(doc => {
            const data = doc.data();
            if (!data.createdAt)
                return;
            const key = data.createdAt.slice(0, 10);
            if (dailyMap[key]) {
                if (data.metalType === 'GOLD')
                    dailyMap[key].gold += data.amount || 0;
                else if (data.metalType === 'SILVER')
                    dailyMap[key].silver += data.amount || 0;
            }
        });
        const dailyChartData = Object.values(dailyMap)
            .sort((a, b) => a.date.localeCompare(b.date))
            .map(d => ({
            date: d.date.slice(5), // Format as MM-DD
            gold: d.gold,
            silver: d.silver
        }));
        res.status(200).json({
            success: true,
            data: {
                totalUsers,
                activePlans,
                plansBreakdown,
                totalGoldMembers,
                totalSilverMembers,
                totalGoldWeight,
                totalSilverWeight,
                monthlyRevenue,
                revenueBreakdown,
                dailyChartData,
                recentActions
            }
        });
    }
    catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};
exports.getDashboardStats = getDashboardStats;
const getTransactions = async (req, res) => {
    try {
        const status = req.query.status;
        const type = req.query.type;
        const userId = req.query.userId;
        let installmentsRef = firebase_1.db.collection('installments');
        if (status)
            installmentsRef = installmentsRef.where('status', '==', status);
        if (userId)
            installmentsRef = installmentsRef.where('userId', '==', userId);
        let digitalRef = firebase_1.db.collection('digitalTransactions');
        if (status)
            digitalRef = digitalRef.where('status', '==', status);
        if (type)
            digitalRef = digitalRef.where('type', '==', type);
        if (userId)
            digitalRef = digitalRef.where('userId', '==', userId);
        const [installmentsSnap, digitalSnap, redemptionsSnap] = await Promise.all([
            installmentsRef.limit(100).get(),
            digitalRef.limit(100).get(),
            (!status || status === 'SUCCESS')
                ? firebase_1.db.collection('userPlans').where('status', '==', 'REDEEMED').limit(100).get()
                : Promise.resolve({ empty: true, docs: [] })
        ]);
        // Manual population of user details since it's NoSQL
        const userCache = {};
        const getUser = async (userId) => {
            if (userCache[userId])
                return userCache[userId];
            const userDoc = await firebase_1.db.collection('users').doc(userId).get();
            if (userDoc.exists) {
                userCache[userId] = {
                    name: userDoc.data()?.name,
                    phone: userDoc.data()?.phone,
                    customId: userDoc.data()?.customId
                };
            }
            else {
                userCache[userId] = { name: 'Unknown', phone: 'Unknown' };
            }
            return userCache[userId];
        };
        const formattedInstallments = [];
        for (const doc of installmentsSnap.docs) {
            const data = doc.data();
            const user = await getUser(data.userId);
            let details = 'Scheme Installment';
            if (data.userPlanId) {
                const userPlanDoc = await firebase_1.db.collection('userPlans').doc(data.userPlanId).get();
                if (userPlanDoc.exists && userPlanDoc.data()?.planId) {
                    const planDoc = await firebase_1.db.collection('plans').doc(userPlanDoc.data()?.planId).get();
                    if (planDoc.exists) {
                        const pData = planDoc.data();
                        let n = pData.name?.toLowerCase().trim() || '';
                        if (pData.metalType === 'GOLD' && pData.schemeType === 'VALUE_BASED')
                            details = 'Gold Value Schemes';
                        else if (pData.metalType === 'GOLD' && pData.schemeType === 'WEIGHT_BASED')
                            details = 'Gold Weight Schemes';
                        else if (pData.metalType === 'SILVER' && pData.schemeType === 'VALUE_BASED')
                            details = 'Silver Value Schemes';
                        else if (pData.metalType === 'SILVER' && pData.schemeType === 'WEIGHT_BASED')
                            details = 'Silver Weight Schemes';
                        else if (n.includes('gold') && (n.includes('weight') || n === 'gold 11 scheme'))
                            details = 'Gold Weight Schemes';
                        else if (n.includes('gold') && (n.includes('value') || n === '11 month gold scheme'))
                            details = 'Gold Value Schemes';
                        else if (n.includes('silver') && (n.includes('weight') || n === 'silver 11 scheme'))
                            details = 'Silver Weight Schemes';
                        else if (n.includes('silver') && (n.includes('value') || n === '11 month silver scheme'))
                            details = 'Silver Value Schemes';
                        else
                            details = pData.name;
                    }
                }
            }
            formattedInstallments.push({
                id: doc.id,
                user,
                type: 'SCHEME_INSTALLMENT',
                details,
                amount: data.amount,
                status: data.status,
                date: data.createdAt,
                model: 'installment',
                raw: data
            });
        }
        const formattedDigital = [];
        for (const doc of digitalSnap.docs) {
            const data = doc.data();
            const user = await getUser(data.userId);
            formattedDigital.push({
                id: doc.id,
                receiptId: data.receiptId,
                user,
                type: `DIGITAL_${data.metalType}_${data.type}`,
                details: `${(data.weight || 0).toFixed(3)}g`,
                amount: data.amount,
                status: data.status,
                date: data.createdAt,
                model: 'digitalTransaction',
                raw: data
            });
        }
        const formattedRedemptions = [];
        if (redemptionsSnap && !redemptionsSnap.empty) {
            for (const doc of redemptionsSnap.docs) {
                const data = doc.data();
                if (userId && data.userId !== userId)
                    continue;
                const user = await getUser(data.userId);
                let details = 'Scheme Redemption';
                if (data.planId) {
                    const planDoc = await firebase_1.db.collection('plans').doc(data.planId).get();
                    if (planDoc.exists) {
                        const pData = planDoc.data();
                        let n = pData.name?.toLowerCase().trim() || '';
                        if (pData.metalType === 'GOLD' && pData.schemeType === 'VALUE_BASED')
                            details = 'Gold Value Schemes';
                        else if (pData.metalType === 'GOLD' && pData.schemeType === 'WEIGHT_BASED')
                            details = 'Gold Weight Schemes';
                        else if (pData.metalType === 'SILVER' && pData.schemeType === 'VALUE_BASED')
                            details = 'Silver Value Schemes';
                        else if (pData.metalType === 'SILVER' && pData.schemeType === 'WEIGHT_BASED')
                            details = 'Silver Weight Schemes';
                        else
                            details = pData.name;
                    }
                }
                // Use redeemedAt for scheme redemption date
                const redDate = data.redeemedAt || data.updatedAt || data.createdAt || data.startDate;
                formattedRedemptions.push({
                    id: doc.id,
                    receiptId: data.receiptId,
                    user,
                    type: 'SCHEME_REDEEM',
                    details,
                    amount: data.totalPaid || 0,
                    status: 'SUCCESS',
                    date: redDate,
                    model: 'userPlan',
                    raw: data
                });
            }
        }
        const unified = [...formattedInstallments, ...formattedDigital, ...formattedRedemptions]
            .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        res.status(200).json({ success: true, data: unified });
    }
    catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};
exports.getTransactions = getTransactions;
const verifyTransaction = async (req, res) => {
    try {
        const id = req.params.id;
        const { model, status } = req.body;
        if (model === 'installment') {
            const installmentRef = firebase_1.db.collection('installments').doc(id);
            const installmentDoc = await installmentRef.get();
            if (!installmentDoc.exists) {
                return res.status(404).json({ success: false, message: 'Installment not found' });
            }
            await installmentRef.update({
                status,
                paidAt: status === 'PAID' ? new Date().toISOString() : null
            });
            // Update the user's plan ledger
            if (status === 'PAID') {
                const installmentData = installmentDoc.data();
                const userPlanRef = firebase_1.db.collection('userPlans').doc(installmentData.userPlanId);
                const userPlanDoc = await userPlanRef.get();
                if (userPlanDoc.exists) {
                    const userPlanData = userPlanDoc.data();
                    const newTotalPaid = (userPlanData.totalPaid || 0) + installmentData.amount;
                    // Push next payment date by 1 month and force to the 1st of the month
                    let nextPaymentDate = new Date(userPlanData.nextPaymentDate || userPlanData.startDate);
                    nextPaymentDate = new Date(nextPaymentDate.getFullYear(), nextPaymentDate.getMonth() + 1, 1);
                    // For weight-based schemes, also update accumulatedWeight using the live metal rate
                    let weightUpdate = {};
                    if (userPlanData.metalType === 'GOLD' || userPlanData.metalType === 'SILVER') {
                        const metalType = userPlanData.metalType;
                        const ratesSnap = await firebase_1.db.collection('metalRates').orderBy('createdAt', 'desc').limit(1).get();
                        if (!ratesSnap.empty) {
                            const rateData = ratesSnap.docs[0].data();
                            const liveRate = metalType === 'GOLD' ? rateData.goldRate : rateData.silverRate;
                            if (liveRate && liveRate > 0) {
                                const addedWeight = installmentData.amount / liveRate;
                                const currentAccumulated = userPlanData.accumulatedWeight || 0;
                                const newAccumulatedWeight = parseFloat((currentAccumulated + addedWeight).toFixed(3));
                                weightUpdate = { accumulatedWeight: newAccumulatedWeight };
                                // Also store calculatedWeight on the installment for audit trail
                                await installmentRef.update({
                                    calculatedWeight: parseFloat(addedWeight.toFixed(3)),
                                    applicableRate: liveRate,
                                    metalType
                                });
                            }
                        }
                    }
                    await userPlanRef.update({
                        totalPaid: newTotalPaid,
                        nextPaymentDate: nextPaymentDate.toISOString(),
                        ...weightUpdate
                    });
                }
            }
            // Send SMS
            if (status === 'PAID' || status === 'FAILED') {
                const installmentData = installmentDoc.data();
                const userDoc = await firebase_1.db.collection('users').doc(installmentData.userId).get();
                const userData = userDoc.data();
                if (userData?.phone) {
                    if (status === 'PAID') {
                        await sms_service_1.smsService.sendPaymentSuccess(userData.phone, userData.name || 'Customer', installmentData.amount.toString());
                    }
                    else {
                        await sms_service_1.smsService.sendPaymentFailed(userData.phone, userData.name || 'Customer', installmentData.amount.toString());
                    }
                }
            }
        }
        else if (model === 'digitalTransaction') {
            const digitalRef = firebase_1.db.collection('digitalTransactions').doc(id);
            const digitalDoc = await digitalRef.get();
            if (!digitalDoc.exists)
                return res.status(404).json({ success: false, message: 'Transaction not found' });
            await digitalRef.update({ status });
            if (status === 'SUCCESS') {
                const txnData = digitalDoc.data();
                if (txnData.type === 'BUY') {
                    const balanceRef = firebase_1.db.collection('digitalBalances').doc(txnData.userId);
                    const balanceDoc = await balanceRef.get();
                    let newGold = 0;
                    let newSilver = 0;
                    if (balanceDoc.exists) {
                        newGold = balanceDoc.data().goldBalance || 0;
                        newSilver = balanceDoc.data().silverBalance || 0;
                    }
                    if (txnData.metalType === 'GOLD')
                        newGold += txnData.weight;
                    if (txnData.metalType === 'SILVER')
                        newSilver += txnData.weight;
                    await balanceRef.set({ goldBalance: newGold, silverBalance: newSilver }, { merge: true });
                    // Send SMS
                    const userDoc = await firebase_1.db.collection('users').doc(txnData.userId).get();
                    const userData = userDoc.data();
                    if (userData?.phone) {
                        if (txnData.metalType === 'GOLD') {
                            await sms_service_1.smsService.sendDigitalGold(userData.phone, userData.name || 'Customer', txnData.weight.toString(), newGold.toString());
                        }
                        else {
                            await sms_service_1.smsService.sendDigitalSilver(userData.phone, userData.name || 'Customer', txnData.weight.toString(), newSilver.toString());
                        }
                    }
                }
            }
        }
        else {
            return res.status(400).json({ success: false, message: 'Invalid model type' });
        }
        res.status(200).json({ success: true, message: 'Transaction verified' });
    }
    catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};
exports.verifyTransaction = verifyTransaction;
const verifyAdminPassword = async (req, res) => {
    try {
        const { password } = req.body;
        if (!password) {
            return res.status(400).json({ success: false, message: 'Password is required' });
        }
        const masterPassword = process.env.ADMIN_MASTER_PASSWORD || 'NSMJCUD@123';
        if (password === masterPassword) {
            return res.status(200).json({ success: true, message: 'Password verified' });
        }
        const adminRef = firebase_1.db.collection('settings').doc('adminAuth');
        const doc = await adminRef.get();
        if (doc.exists) {
            const data = doc.data();
            if (data?.hashedPassword) {
                const bcrypt = require('bcrypt'); // Lazy load just in case
                const isMatch = await bcrypt.compare(password, data.hashedPassword);
                if (isMatch) {
                    return res.status(200).json({ success: true, message: 'Password verified' });
                }
            }
        }
        return res.status(401).json({ success: false, message: 'Incorrect Password' });
    }
    catch (error) {
        console.error('Verify Admin Password Error:', error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
};
exports.verifyAdminPassword = verifyAdminPassword;
const deleteCustomer = async (req, res) => {
    try {
        const id = req.params.id;
        const { adminPassword } = req.body;
        if (!adminPassword) {
            return res.status(400).json({ success: false, message: 'Admin password is required for deletion' });
        }
        // Verify admin password securely on the server
        const masterPassword = process.env.ADMIN_MASTER_PASSWORD || 'NSMJCUD@123';
        let isPasswordValid = false;
        if (adminPassword === masterPassword) {
            isPasswordValid = true;
        }
        else {
            const adminRef = firebase_1.db.collection('settings').doc('adminAuth');
            const doc = await adminRef.get();
            if (doc.exists) {
                const data = doc.data();
                if (data?.hashedPassword) {
                    const bcrypt = require('bcrypt');
                    isPasswordValid = await bcrypt.compare(adminPassword, data.hashedPassword);
                }
            }
        }
        if (!isPasswordValid) {
            return res.status(401).json({ success: false, message: 'Incorrect Admin Password. Deletion aborted.' });
        }
        // Begin deletion process
        const userRef = firebase_1.db.collection('users').doc(id);
        const userDoc = await userRef.get();
        if (!userDoc.exists) {
            return res.status(404).json({ success: false, message: 'Customer not found' });
        }
        // Delete everything concurrently via Promise.all (for independent collections)
        const digitalBalancesRef = firebase_1.db.collection('digitalBalances').doc(id);
        // Get all transactions
        const txnsSnap = await firebase_1.db.collection('digitalTransactions').where('userId', '==', id).get();
        const plansSnap = await firebase_1.db.collection('userPlans').where('userId', '==', id).get();
        const installmentsSnap = await firebase_1.db.collection('installments').where('userId', '==', id).get();
        // Use a batch for multiple docs to ensure atomicity (up to 500 ops)
        const batch = firebase_1.db.batch();
        // Add txns to batch
        txnsSnap.docs.forEach(doc => batch.delete(doc.ref));
        // Add plans to batch
        plansSnap.docs.forEach(doc => batch.delete(doc.ref));
        // Add installments to batch
        installmentsSnap.docs.forEach(doc => batch.delete(doc.ref));
        // Delete digital balance
        batch.delete(digitalBalancesRef);
        // Finally, delete the user profile itself
        batch.delete(userRef);
        // Commit all deletions
        await batch.commit();
        console.log(`[ADMIN] Customer ${id} and all associated data permanently deleted.`);
        res.status(200).json({ success: true, message: 'Customer deleted successfully' });
    }
    catch (error) {
        console.error('Delete Customer Error:', error);
        res.status(500).json({ success: false, message: 'Failed to delete customer', error: error.message });
    }
};
exports.deleteCustomer = deleteCustomer;
const getDeletedAccounts = async (req, res) => {
    try {
        const search = typeof req.query.search === 'string' ? req.query.search : undefined;
        const records = await (0, accountArchive_service_1.listDeletedAccountsArchive)(search);
        return res.status(200).json({ success: true, data: records });
    }
    catch (error) {
        console.error('Get Deleted Accounts Error:', error);
        return res.status(500).json({ success: false, message: 'Failed to fetch deleted accounts', error: error.message });
    }
};
exports.getDeletedAccounts = getDeletedAccounts;
const getDeletedAccountDetails = async (req, res) => {
    try {
        const archiveId = String(req.params.archiveId || '').trim();
        if (!archiveId) {
            return res.status(400).json({ success: false, message: 'Archive ID is required' });
        }
        const details = await (0, accountArchive_service_1.getDeletedAccountArchiveDetails)(archiveId);
        if (!details) {
            return res.status(404).json({ success: false, message: 'Deleted account archive not found' });
        }
        return res.status(200).json({ success: true, data: details });
    }
    catch (error) {
        console.error('Get Deleted Account Details Error:', error);
        return res.status(500).json({ success: false, message: 'Failed to fetch deleted account details', error: error.message });
    }
};
exports.getDeletedAccountDetails = getDeletedAccountDetails;
//# sourceMappingURL=admin.controller.js.map