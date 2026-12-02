export interface ArchiveDeleteResult {
    archiveId: string;
    customerId: string;
    deletionDate: string;
    firebaseAuthDeleted: boolean;
    counts: {
        schemes: number;
        digiGold: number;
        digiSilver: number;
        redemptions: number;
        payments: number;
        transactions: number;
        notifications: number;
    };
}
export declare function archiveAndDeleteCustomerAccount(userId: string): Promise<ArchiveDeleteResult>;
export declare function listDeletedAccountsArchive(search?: string): Promise<{
    archiveId: string;
    customerId: any;
    customerName: any;
    mobileNumber: any;
    email: any;
    registrationDate: any;
    deletionDate: any;
    numberOfSchemes: any;
    totalGoldPurchasedGrams: any;
    totalGoldPurchasedAmount: any;
    totalSilverPurchasedGrams: any;
    totalSilverPurchasedAmount: any;
    totalRedemptions: any;
    totalGoldRedeemedGrams: any;
    totalSilverRedeemedGrams: any;
    archiveVerified: boolean;
}[]>;
export declare function getDeletedAccountArchiveDetails(archiveId: string): Promise<{
    summary: {
        archiveId: string;
    };
    profile: FirebaseFirestore.DocumentData | undefined;
    walletSnapshot: any;
    schemes: Record<string, any>[];
    goldSchemes: Record<string, any>[];
    silverSchemes: Record<string, any>[];
    digiGold: Record<string, any>[];
    digiSilver: Record<string, any>[];
    redemptions: Record<string, any>[];
    goldRedemptions: Record<string, any>[];
    silverRedemptions: Record<string, any>[];
    payments: Record<string, any>[];
    transactions: Record<string, any>[];
} | null>;
//# sourceMappingURL=accountArchive.service.d.ts.map