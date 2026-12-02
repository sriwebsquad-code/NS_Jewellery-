"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.archiveAndDeleteCustomerAccount = archiveAndDeleteCustomerAccount;
exports.listDeletedAccountsArchive = listDeletedAccountsArchive;
exports.getDeletedAccountArchiveDetails = getDeletedAccountArchiveDetails;
const auth_1 = require("firebase-admin/auth");
const firebase_1 = __importStar(require("../config/firebase"));
const BATCH_LIMIT = 400;
/**
 * Recursively removes undefined values so Firestore never rejects writes.
 */
function sanitizeForFirestore(value) {
    if (value === undefined)
        return null;
    if (value === null || typeof value !== 'object')
        return value;
    if (Array.isArray(value)) {
        return value.map((item) => sanitizeForFirestore(item));
    }
    const clean = {};
    for (const [k, v] of Object.entries(value)) {
        if (v !== undefined) {
            clean[k] = sanitizeForFirestore(v);
        }
    }
    return clean;
}
async function commitWritesInChunks(ops) {
    for (let i = 0; i < ops.length; i += BATCH_LIMIT) {
        const chunk = ops.slice(i, i + BATCH_LIMIT);
        const batch = firebase_1.db.batch();
        for (const op of chunk) {
            batch.set(op.ref, sanitizeForFirestore(op.data));
        }
        await batch.commit();
    }
}
async function commitDeletesInChunks(refs) {
    const uniqueMap = new Map();
    for (const ref of refs) {
        uniqueMap.set(ref.path, ref);
    }
    const uniqueRefs = Array.from(uniqueMap.values());
    for (let i = 0; i < uniqueRefs.length; i += BATCH_LIMIT) {
        const chunk = uniqueRefs.slice(i, i + BATCH_LIMIT);
        const batch = firebase_1.db.batch();
        for (const ref of chunk) {
            batch.delete(ref);
        }
        await batch.commit();
    }
}
function formatPlanName(name, schemeType, metalType) {
    if (schemeType && metalType) {
        if (metalType === 'GOLD' && schemeType === 'VALUE_BASED')
            return 'Gold Value Schemes';
        if (metalType === 'GOLD' && schemeType === 'WEIGHT_BASED')
            return 'Gold Weight Schemes';
        if (metalType === 'SILVER' && schemeType === 'VALUE_BASED')
            return 'Silver Value Schemes';
        if (metalType === 'SILVER' && schemeType === 'WEIGHT_BASED')
            return 'Silver Weight Schemes';
    }
    if (!name)
        return 'Savings Scheme';
    const n = name.toLowerCase().trim();
    if (n.includes('gold') && (n.includes('weight') || n === 'gold 11 scheme'))
        return 'Gold Weight Schemes';
    if (n.includes('gold') && (n.includes('value') || n === '11 month gold scheme'))
        return 'Gold Value Schemes';
    if (n.includes('silver') && (n.includes('weight') || n === 'silver 11 scheme'))
        return 'Silver Weight Schemes';
    if (n.includes('silver') && (n.includes('value') || n === '11 month silver scheme'))
        return 'Silver Value Schemes';
    return name;
}
async function deleteFirebaseAuthIfPresent(userId, phone) {
    const auth = (0, auth_1.getAuth)(firebase_1.default);
    let deleted = false;
    try {
        await auth.deleteUser(userId);
        deleted = true;
    }
    catch (err) {
        if (err?.code !== 'auth/user-not-found' && err?.code !== 'auth/configuration-not-found') {
            console.warn(`[ARCHIVE] Firebase Auth deleteUser(${userId}) warning:`, err?.message || err);
        }
    }
    if (phone) {
        const clean = phone.replace(/\s+/g, '');
        const e164 = clean.startsWith('+') ? clean : `+91${clean.replace(/^91/, '')}`;
        try {
            const userRecord = await auth.getUserByPhoneNumber(e164);
            if (userRecord && userRecord.uid !== userId) {
                await auth.deleteUser(userRecord.uid);
                deleted = true;
            }
        }
        catch (err) {
            if (err?.code !== 'auth/user-not-found' && err?.code !== 'auth/configuration-not-found') {
                console.warn(`[ARCHIVE] Firebase Auth getUserByPhoneNumber(${e164}) warning:`, err?.message || err);
            }
        }
    }
    return deleted;
}
async function archiveAndDeleteCustomerAccount(userId) {
    const userRef = firebase_1.db.collection('users').doc(userId);
    const userDoc = await userRef.get();
    if (!userDoc.exists) {
        const err = new Error('Customer account not found');
        err.statusCode = 404;
        throw err;
    }
    const rawUser = userDoc.data();
    if (rawUser.role === 'ADMIN') {
        const err = new Error('Admin accounts cannot be deleted via customer deletion');
        err.statusCode = 403;
        throw err;
    }
    const deletionDate = new Date().toISOString();
    const baseCustomerId = rawUser.customId || userId;
    // Preserve historical archives: never overwrite an existing deleted_accounts doc ID
    let archiveId = baseCustomerId;
    const candidateRef = firebase_1.db.collection('deleted_accounts').doc(archiveId);
    const existingArchive = await candidateRef.get();
    if (existingArchive.exists) {
        archiveId = `${baseCustomerId}_${Date.now()}`;
    }
    const archiveRef = firebase_1.db.collection('deleted_accounts').doc(archiveId);
    // Collect all active customer-scoped records
    const [balanceDoc, userPlansSnap, installmentsByUserSnap, digitalTxnsSnap, ordersSnap, notificationsSnap, plansCatalogSnap,] = await Promise.all([
        firebase_1.db.collection('digitalBalances').doc(userId).get(),
        firebase_1.db.collection('userPlans').where('userId', '==', userId).get(),
        firebase_1.db.collection('installments').where('userId', '==', userId).get(),
        firebase_1.db.collection('digitalTransactions').where('userId', '==', userId).get(),
        firebase_1.db.collection('orders').where('userId', '==', userId).get(),
        firebase_1.db.collection('notifications').where('userId', '==', userId).get(),
        firebase_1.db.collection('plans').get(),
    ]);
    const plansCatalogMap = {};
    plansCatalogSnap.docs.forEach((d) => {
        plansCatalogMap[d.id] = { id: d.id, ...d.data() };
    });
    // Also fetch any installments linked by userPlanId in case userId wasn't stored on an old installment doc
    const installmentsMap = new Map();
    installmentsByUserSnap.docs.forEach((doc) => {
        installmentsMap.set(doc.id, { ref: doc.ref, data: { id: doc.id, ...doc.data() } });
    });
    for (const upDoc of userPlansSnap.docs) {
        const byPlanSnap = await firebase_1.db.collection('installments').where('userPlanId', '==', upDoc.id).get();
        byPlanSnap.docs.forEach((instDoc) => {
            if (!installmentsMap.has(instDoc.id)) {
                installmentsMap.set(instDoc.id, { ref: instDoc.ref, data: { id: instDoc.id, ...instDoc.data() } });
            }
        });
    }
    const allInstallments = Array.from(installmentsMap.values()).map((entry) => entry.data);
    // A. Customer Profile (sanitized, without MPIN)
    const sanitizedProfile = {
        customerId: baseCustomerId,
        archiveId,
        originalUserId: userId,
        fullName: rawUser.name || '',
        name: rawUser.name || '',
        gender: rawUser.gender || '',
        dob: rawUser.dob || '',
        mobileNumber: rawUser.phone || '',
        phone: rawUser.phone || '',
        email: rawUser.email || '',
        address: rawUser.address || '',
        city: rawUser.city || '',
        state: rawUser.state || '',
        pincode: rawUser.pincode || '',
        kycStatus: rawUser.kycStatus || 'PENDING',
        kycDocumentType: rawUser.kycDocumentType || null,
        aadharNumber: rawUser.aadharNumber || null,
        panStatus: rawUser.panStatus || null,
        panNumber: rawUser.panNumber || null,
        role: rawUser.role || 'CUSTOMER',
        registrationDate: rawUser.createdAt || null,
        createdAt: rawUser.createdAt || null,
        accountDeletionDate: deletionDate,
        deletionReason: 'CUSTOMER_SELF_DELETE',
    };
    // F. Wallet snapshot at deletion time
    const balanceData = balanceDoc.exists ? balanceDoc.data() : {};
    const walletSnapshot = {
        goldBalance: parseFloat(Number(balanceData.goldBalance || 0).toFixed(3)),
        silverBalance: parseFloat(Number(balanceData.silverBalance || 0).toFixed(3)),
        capturedAt: deletionDate,
    };
    // B. Gold and Silver Schemes + complete payment history per scheme
    const schemesArchive = [];
    const schemeRedemptions = [];
    for (const upDoc of userPlansSnap.docs) {
        const up = upDoc.data();
        const catalogPlan = plansCatalogMap[up.planId] || {};
        const schemeType = up.schemeType || catalogPlan.schemeType || null;
        const metalType = up.metalType || catalogPlan.metalType || null;
        const schemeName = formatPlanName(catalogPlan.name || up.planName || '', schemeType, metalType);
        const durationMonths = Number(catalogPlan.durationMonths || up.durationMonths || 11);
        const monthlyInstallment = Number(up.monthlyAmount || 0);
        const schemeInstallments = allInstallments
            .filter((inst) => inst.userPlanId === upDoc.id)
            .sort((a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime());
        const paidInstallments = schemeInstallments.filter((inst) => inst.status === 'PAID');
        const dynamicPaidAmount = paidInstallments.reduce((sum, inst) => sum + Number(inst.amount || 0), 0);
        const totalPaidAmount = paidInstallments.length > 0 ? dynamicPaidAmount : Number(up.totalPaid || 0);
        const numberOfInstallments = paidInstallments.length;
        const expectedTotal = durationMonths * monthlyInstallment;
        const pendingAmount = expectedTotal > 0 ? Math.max(0, expectedTotal - totalPaidAmount) : 0;
        const schemeRecord = {
            schemeId: upDoc.id,
            planId: up.planId || null,
            schemeName,
            schemeType,
            metalType,
            durationMonths,
            monthlyInstallment,
            totalPaidAmount,
            numberOfInstallments,
            pendingAmount,
            accumulatedWeight: parseFloat(Number(up.accumulatedWeight || 0).toFixed(3)),
            schemeStartDate: up.startDate || up.createdAt || null,
            schemeEndDate: up.endDate || null,
            nextPaymentDate: up.nextPaymentDate || null,
            schemeStatus: up.status || 'ACTIVE',
            redeemedAt: up.redeemedAt || null,
            receiptId: up.receiptId || null,
            paymentHistory: schemeInstallments.map((inst, idx) => ({
                installmentId: inst.id,
                installmentNumber: idx + 1,
                amount: Number(inst.amount || 0),
                status: inst.status || 'PENDING',
                paidAt: inst.paidAt || null,
                createdAt: inst.createdAt || null,
                calculatedWeight: inst.calculatedWeight || null,
                applicableRate: inst.applicableRate || null,
                metalType: inst.metalType || metalType || null,
                receiptId: inst.receiptId || null,
                orderId: inst.orderId || null,
            })),
        };
        schemesArchive.push(schemeRecord);
        if (up.status === 'REDEEMED') {
            schemeRedemptions.push({
                id: `scheme_redeem_${upDoc.id}`,
                redemptionSource: 'SCHEME',
                metalType: metalType || 'UNKNOWN',
                schemeId: upDoc.id,
                schemeName,
                goldRedemptionQuantity: metalType === 'GOLD' ? parseFloat(Number(up.accumulatedWeight || 0).toFixed(3)) : 0,
                silverRedemptionQuantity: metalType === 'SILVER' ? parseFloat(Number(up.accumulatedWeight || 0).toFixed(3)) : 0,
                quantity: parseFloat(Number(up.accumulatedWeight || 0).toFixed(3)),
                redemptionAmount: totalPaidAmount,
                redemptionDate: up.redeemedAt || up.updatedAt || up.endDate || up.createdAt || null,
                transactionId: up.receiptId || upDoc.id,
                receiptId: up.receiptId || null,
                redemptionStatus: 'REDEEMED',
            });
        }
    }
    // C & D. Digi Gold and Digi Silver + E. Digital Redemptions
    const allDigitalTxns = digitalTxnsSnap.docs
        .map((doc) => ({ id: doc.id, ...doc.data() }))
        .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    const digiGoldTxns = [];
    const digiSilverTxns = [];
    const digitalRedemptions = [];
    let totalGoldPurchasedGrams = 0;
    let totalGoldPurchasedAmount = 0;
    let totalSilverPurchasedGrams = 0;
    let totalSilverPurchasedAmount = 0;
    let totalGoldRedeemedGrams = 0;
    let totalSilverRedeemedGrams = 0;
    for (const txn of allDigitalTxns) {
        const metalType = (txn.metalType || '').toUpperCase();
        const txnType = (txn.type || '').toUpperCase();
        const weight = parseFloat(Number(txn.weight || 0).toFixed(3));
        const amount = Number(txn.amount || 0);
        const rate = txn.rate
            ? Number(txn.rate)
            : weight > 0 && amount > 0
                ? parseFloat((amount / weight).toFixed(2))
                : 0;
        const isCompleted = txn.status === 'SUCCESS' || txn.status === 'PAID' || txn.status === 'REDEEMED';
        const formattedDigiTxn = {
            id: txn.id,
            transactionId: txn.receiptId || txn.id,
            receiptId: txn.receiptId || null,
            orderId: txn.orderId || null,
            type: txnType,
            metalType,
            quantity: weight,
            weight,
            amount,
            rate,
            purchaseDate: txn.createdAt || null,
            finalizedAt: txn.finalizedAt || null,
            businessDate: txn.businessDate || null,
            paymentStatus: txn.status || 'PENDING',
        };
        if (metalType === 'GOLD') {
            if (txnType === 'BUY') {
                digiGoldTxns.push(formattedDigiTxn);
                if (isCompleted) {
                    totalGoldPurchasedGrams += weight;
                    totalGoldPurchasedAmount += amount;
                }
            }
            else if (txnType === 'REDEEM' || txnType === 'SELL') {
                digitalRedemptions.push({
                    id: txn.id,
                    redemptionSource: 'DIGITAL_GOLD',
                    metalType: 'GOLD',
                    goldRedemptionQuantity: weight,
                    silverRedemptionQuantity: 0,
                    quantity: weight,
                    redemptionAmount: amount,
                    rate,
                    redemptionDate: txn.createdAt || null,
                    transactionId: txn.receiptId || txn.id,
                    receiptId: txn.receiptId || null,
                    redemptionStatus: txn.status || 'SUCCESS',
                });
                if (isCompleted) {
                    totalGoldRedeemedGrams += weight;
                }
            }
        }
        else if (metalType === 'SILVER') {
            if (txnType === 'BUY') {
                digiSilverTxns.push(formattedDigiTxn);
                if (isCompleted) {
                    totalSilverPurchasedGrams += weight;
                    totalSilverPurchasedAmount += amount;
                }
            }
            else if (txnType === 'REDEEM' || txnType === 'SELL') {
                digitalRedemptions.push({
                    id: txn.id,
                    redemptionSource: 'DIGITAL_SILVER',
                    metalType: 'SILVER',
                    goldRedemptionQuantity: 0,
                    silverRedemptionQuantity: weight,
                    quantity: weight,
                    redemptionAmount: amount,
                    rate,
                    redemptionDate: txn.createdAt || null,
                    transactionId: txn.receiptId || txn.id,
                    receiptId: txn.receiptId || null,
                    redemptionStatus: txn.status || 'SUCCESS',
                });
                if (isCompleted) {
                    totalSilverRedeemedGrams += weight;
                }
            }
        }
    }
    for (const sr of schemeRedemptions) {
        if (sr.metalType === 'GOLD') {
            totalGoldRedeemedGrams += Number(sr.goldRedemptionQuantity || 0);
        }
        else if (sr.metalType === 'SILVER') {
            totalSilverRedeemedGrams += Number(sr.silverRedemptionQuantity || 0);
        }
    }
    const allRedemptions = [...digitalRedemptions, ...schemeRedemptions].sort((a, b) => new Date(b.redemptionDate || 0).getTime() - new Date(a.redemptionDate || 0).getTime());
    // Payment history (installments + orders)
    const allOrders = ordersSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    const paymentsArchive = [
        ...allInstallments.map((inst) => ({
            id: `inst_${inst.id}`,
            source: 'SCHEME_INSTALLMENT',
            userPlanId: inst.userPlanId || null,
            amount: Number(inst.amount || 0),
            status: inst.status || 'PENDING',
            paidAt: inst.paidAt || null,
            createdAt: inst.createdAt || null,
            receiptId: inst.receiptId || null,
            orderId: inst.orderId || null,
            metalType: inst.metalType || null,
            calculatedWeight: inst.calculatedWeight || null,
            applicableRate: inst.applicableRate || null,
        })),
        ...allOrders.map((ord) => ({
            id: `order_${ord.id}`,
            source: 'CASHFREE_ORDER',
            orderId: ord.orderId || ord.id,
            itemType: ord.itemType || null,
            planId: ord.planId || null,
            amount: Number(ord.amount || 0),
            status: ord.status || 'PENDING',
            createdAt: ord.createdAt || null,
            updatedAt: ord.updatedAt || null,
        })),
    ].sort((a, b) => new Date(b.createdAt || b.paidAt || 0).getTime() - new Date(a.createdAt || a.paidAt || 0).getTime());
    // Complete unified transaction records
    const transactionsArchive = [
        ...allDigitalTxns.map((txn) => ({
            id: `digi_${txn.id}`,
            originalId: txn.id,
            category: `DIGITAL_${(txn.metalType || '').toUpperCase()}_${(txn.type || '').toUpperCase()}`,
            type: txn.type || null,
            metalType: txn.metalType || null,
            weight: parseFloat(Number(txn.weight || 0).toFixed(3)),
            amount: Number(txn.amount || 0),
            status: txn.status || null,
            receiptId: txn.receiptId || null,
            orderId: txn.orderId || null,
            date: txn.createdAt || null,
        })),
        ...allInstallments.map((inst) => ({
            id: `inst_${inst.id}`,
            originalId: inst.id,
            category: 'SCHEME_INSTALLMENT',
            type: 'INSTALLMENT',
            metalType: inst.metalType || null,
            weight: inst.calculatedWeight ? parseFloat(Number(inst.calculatedWeight).toFixed(3)) : null,
            amount: Number(inst.amount || 0),
            status: inst.status || null,
            receiptId: inst.receiptId || null,
            orderId: inst.orderId || null,
            userPlanId: inst.userPlanId || null,
            date: inst.paidAt || inst.createdAt || null,
        })),
        ...schemeRedemptions.map((sr) => ({
            id: `redeem_${sr.schemeId}`,
            originalId: sr.schemeId,
            category: 'SCHEME_REDEEM',
            type: 'REDEEM',
            metalType: sr.metalType || null,
            weight: sr.quantity || 0,
            amount: sr.redemptionAmount || 0,
            status: 'REDEEMED',
            receiptId: sr.receiptId || null,
            date: sr.redemptionDate || null,
        })),
    ].sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());
    const notificationsArchive = notificationsSnap.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
    }));
    const summary = {
        archiveId,
        customerId: baseCustomerId,
        originalUserId: userId,
        customerName: rawUser.name || '',
        mobileNumber: rawUser.phone || '',
        email: rawUser.email || '',
        gender: rawUser.gender || '',
        dob: rawUser.dob || '',
        address: rawUser.address || '',
        city: rawUser.city || '',
        state: rawUser.state || '',
        pincode: rawUser.pincode || '',
        registrationDate: rawUser.createdAt || null,
        deletionDate,
        numberOfSchemes: schemesArchive.length,
        totalGoldPurchasedGrams: parseFloat(totalGoldPurchasedGrams.toFixed(3)),
        totalGoldPurchasedAmount: parseFloat(totalGoldPurchasedAmount.toFixed(2)),
        totalSilverPurchasedGrams: parseFloat(totalSilverPurchasedGrams.toFixed(3)),
        totalSilverPurchasedAmount: parseFloat(totalSilverPurchasedAmount.toFixed(2)),
        totalGoldRedeemedGrams: parseFloat(totalGoldRedeemedGrams.toFixed(3)),
        totalSilverRedeemedGrams: parseFloat(totalSilverRedeemedGrams.toFixed(3)),
        totalRedemptions: allRedemptions.length,
        totalPaymentsCount: paymentsArchive.length,
        totalTransactionsCount: transactionsArchive.length,
        walletBalancesAtDeletion: walletSnapshot,
        archiveVerified: false,
        expectedCounts: {
            schemes: schemesArchive.length,
            digiGold: digiGoldTxns.length,
            digiSilver: digiSilverTxns.length,
            redemptions: allRedemptions.length,
            payments: paymentsArchive.length,
            transactions: transactionsArchive.length,
            notifications: notificationsArchive.length,
        },
    };
    // Step 1: Write root archive document + subcollections
    const writeOps = [
        { ref: archiveRef, data: summary },
        { ref: archiveRef.collection('profile').doc('details'), data: sanitizedProfile },
        { ref: archiveRef.collection('wallet_snapshot').doc('balances'), data: walletSnapshot },
    ];
    schemesArchive.forEach((item) => {
        writeOps.push({ ref: archiveRef.collection('schemes').doc(item.schemeId), data: item });
    });
    digiGoldTxns.forEach((item) => {
        writeOps.push({ ref: archiveRef.collection('digi_gold').doc(item.id), data: item });
    });
    digiSilverTxns.forEach((item) => {
        writeOps.push({ ref: archiveRef.collection('digi_silver').doc(item.id), data: item });
    });
    allRedemptions.forEach((item) => {
        writeOps.push({ ref: archiveRef.collection('redemptions').doc(item.id), data: item });
    });
    paymentsArchive.forEach((item) => {
        writeOps.push({ ref: archiveRef.collection('payments').doc(item.id), data: item });
    });
    transactionsArchive.forEach((item) => {
        writeOps.push({ ref: archiveRef.collection('transactions').doc(item.id), data: item });
    });
    notificationsArchive.forEach((item) => {
        writeOps.push({ ref: archiveRef.collection('notifications').doc(item.id), data: item });
    });
    await commitWritesInChunks(writeOps);
    // Step 2: Verify archive integrity before any active deletion
    const [verifiedRoot, verifiedProfile, verifiedWallet, verifiedSchemes, verifiedGold, verifiedSilver, verifiedRedemptions, verifiedPayments, verifiedTxns,] = await Promise.all([
        archiveRef.get(),
        archiveRef.collection('profile').doc('details').get(),
        archiveRef.collection('wallet_snapshot').doc('balances').get(),
        archiveRef.collection('schemes').get(),
        archiveRef.collection('digi_gold').get(),
        archiveRef.collection('digi_silver').get(),
        archiveRef.collection('redemptions').get(),
        archiveRef.collection('payments').get(),
        archiveRef.collection('transactions').get(),
    ]);
    if (!verifiedRoot.exists ||
        !verifiedProfile.exists ||
        !verifiedWallet.exists ||
        verifiedSchemes.size !== schemesArchive.length ||
        verifiedGold.size !== digiGoldTxns.length ||
        verifiedSilver.size !== digiSilverTxns.length ||
        verifiedRedemptions.size !== allRedemptions.length ||
        verifiedPayments.size !== paymentsArchive.length ||
        verifiedTxns.size !== transactionsArchive.length) {
        throw new Error('Archive verification failed. Active account deletion aborted.');
    }
    await archiveRef.update({
        archiveVerified: true,
        verifiedAt: new Date().toISOString(),
    });
    // Step 3: Delete Firebase Authentication record if present
    const firebaseAuthDeleted = await deleteFirebaseAuthIfPresent(userId, rawUser.phone);
    // Step 4: Remove active profile & active account-specific records
    const deleteRefs = [
        userRef,
        balanceDoc.ref,
        ...userPlansSnap.docs.map((d) => d.ref),
        ...Array.from(installmentsMap.values()).map((entry) => entry.ref),
        ...digitalTxnsSnap.docs.map((d) => d.ref),
        ...ordersSnap.docs.map((d) => d.ref),
        ...notificationsSnap.docs.map((d) => d.ref),
    ];
    await commitDeletesInChunks(deleteRefs);
    console.log(`[ARCHIVE] Archived customer ${baseCustomerId} (userId=${userId}) into deleted_accounts/${archiveId} and removed ${deleteRefs.length} active refs.`);
    return {
        archiveId,
        customerId: baseCustomerId,
        deletionDate,
        firebaseAuthDeleted,
        counts: {
            schemes: schemesArchive.length,
            digiGold: digiGoldTxns.length,
            digiSilver: digiSilverTxns.length,
            redemptions: allRedemptions.length,
            payments: paymentsArchive.length,
            transactions: transactionsArchive.length,
            notifications: notificationsArchive.length,
        },
    };
}
async function listDeletedAccountsArchive(search) {
    const snapshot = await firebase_1.db.collection('deleted_accounts').get();
    let rows = snapshot.docs.map((doc) => {
        const data = doc.data();
        return {
            archiveId: doc.id,
            customerId: data.customerId || doc.id,
            customerName: data.customerName || 'N/A',
            mobileNumber: data.mobileNumber || '',
            email: data.email || '',
            registrationDate: data.registrationDate || null,
            deletionDate: data.deletionDate || null,
            numberOfSchemes: data.numberOfSchemes || 0,
            totalGoldPurchasedGrams: data.totalGoldPurchasedGrams || 0,
            totalGoldPurchasedAmount: data.totalGoldPurchasedAmount || 0,
            totalSilverPurchasedGrams: data.totalSilverPurchasedGrams || 0,
            totalSilverPurchasedAmount: data.totalSilverPurchasedAmount || 0,
            totalRedemptions: data.totalRedemptions || 0,
            totalGoldRedeemedGrams: data.totalGoldRedeemedGrams || 0,
            totalSilverRedeemedGrams: data.totalSilverRedeemedGrams || 0,
            archiveVerified: Boolean(data.archiveVerified),
        };
    });
    if (search && search.trim()) {
        const q = search.trim().toLowerCase();
        rows = rows.filter((r) => (r.customerName || '').toLowerCase().includes(q) ||
            (r.mobileNumber || '').toLowerCase().includes(q) ||
            (r.customerId || '').toLowerCase().includes(q) ||
            (r.archiveId || '').toLowerCase().includes(q));
    }
    rows.sort((a, b) => new Date(b.deletionDate || 0).getTime() - new Date(a.deletionDate || 0).getTime());
    return rows;
}
async function getDeletedAccountArchiveDetails(archiveId) {
    const archiveRef = firebase_1.db.collection('deleted_accounts').doc(archiveId);
    const rootDoc = await archiveRef.get();
    if (!rootDoc.exists) {
        return null;
    }
    const [profileDoc, walletDoc, schemesSnap, digiGoldSnap, digiSilverSnap, redemptionsSnap, paymentsSnap, transactionsSnap,] = await Promise.all([
        archiveRef.collection('profile').doc('details').get(),
        archiveRef.collection('wallet_snapshot').doc('balances').get(),
        archiveRef.collection('schemes').get(),
        archiveRef.collection('digi_gold').get(),
        archiveRef.collection('digi_silver').get(),
        archiveRef.collection('redemptions').get(),
        archiveRef.collection('payments').get(),
        archiveRef.collection('transactions').get(),
    ]);
    const summary = rootDoc.data() || {};
    const profile = profileDoc.exists ? profileDoc.data() : {};
    const walletSnapshot = walletDoc.exists ? walletDoc.data() : summary.walletBalancesAtDeletion || { goldBalance: 0, silverBalance: 0 };
    const schemes = schemesSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const goldSchemes = schemes.filter((s) => (s.metalType || '').toUpperCase() === 'GOLD');
    const silverSchemes = schemes.filter((s) => (s.metalType || '').toUpperCase() === 'SILVER');
    const digiGold = digiGoldSnap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => new Date(b.purchaseDate || 0).getTime() - new Date(a.purchaseDate || 0).getTime());
    const digiSilver = digiSilverSnap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => new Date(b.purchaseDate || 0).getTime() - new Date(a.purchaseDate || 0).getTime());
    const redemptions = redemptionsSnap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => new Date(b.redemptionDate || 0).getTime() - new Date(a.redemptionDate || 0).getTime());
    const goldRedemptions = redemptions.filter((r) => (r.metalType || '').toUpperCase() === 'GOLD');
    const silverRedemptions = redemptions.filter((r) => (r.metalType || '').toUpperCase() === 'SILVER');
    const payments = paymentsSnap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => new Date(b.createdAt || b.paidAt || 0).getTime() - new Date(a.createdAt || a.paidAt || 0).getTime());
    const transactions = transactionsSnap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());
    return {
        summary: { archiveId: rootDoc.id, ...summary },
        profile,
        walletSnapshot,
        schemes,
        goldSchemes,
        silverSchemes,
        digiGold,
        digiSilver,
        redemptions,
        goldRedemptions,
        silverRedemptions,
        payments,
        transactions,
    };
}
//# sourceMappingURL=accountArchive.service.js.map