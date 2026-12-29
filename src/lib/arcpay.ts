import type { ArcpayClient } from 'arcpay-sdk';
import { PUBLIC_ARCPAY_KEY } from '$env/static/public';
import { releaseTopLayer } from './utils/dialogLayer';
import { createArcpayLookup } from './utils/arcpayLookup';

declare interface TransactionConfirmation {
    txIDs: string[];
}

declare interface Sale {
    price: number;
    start_price?: number;
    buyer_address?: string;
    seller_address?: string;
    currency?: string;
    status?: string;
    type?: string;
}

declare interface Auction {
    start_price: number;
    end_price?: number;
    start_time?: string;
    end_time?: string;
    status?: string;
}

export interface Listing {
    account_id: number;
    app_id: number;
    asset_creator: string;
    asset_id: string;
    asset_qty: number;
    asset_thumbnail: string;
    asset_type: string;
    auctions: Auction[]; 
    chain: string;
    created_at: string;
    id: string;
    currency: string;
    name: string;
    type: string;
    sales: Sale[];
    seller_address: string;
    status: string;
    tags: string | null;
    updated_at: string | null;
}

// Create a browser-only version of the client creation
const createBrowserClient = async () => {
    if (typeof window !== 'undefined') {
        try {
            const arcpaySdk = await import('arcpay-sdk');
            return arcpaySdk.createClient('voi:mainnet', {
                apiKey: PUBLIC_ARCPAY_KEY,
                darkMode: true,
            });
        } catch (error) {
            console.error('Error loading arcpay-sdk:', error);
            return undefined;
        }
    }
    return undefined;
}

export const getArcpayClient = async (): Promise<ArcpayClient | undefined> => {
    return createBrowserClient();
}

const { getTokenListing, invalidate: invalidateListingsCache } = createArcpayLookup(async () =>
    (await getArcpayClient())?.getListings()
);
export { getTokenListing };

// The SDK disables its dialog portal, so its window stays inside the element it mounts in.
const arcpayWindow = { host: 'body > [id^="arcpay-"]', window: '[role="dialog"]' };

export const buyToken = async (listingId: string): Promise<string | undefined> => {
    const client = await getArcpayClient();
    if (!client) return undefined;
    
    const isDarkMode = document.documentElement.classList.contains('dark');
    client.toggleDarkMode(isDarkMode);
    let tx: TransactionConfirmation | undefined;
    const restore = releaseTopLayer(document, arcpayWindow);
    try {
        tx = await client.buy(listingId);
    } finally {
        restore();
    }
    console.log(tx);
    
    // Invalidate cache after buying a token
    invalidateListingsCache();
    
    if (tx) {
        return tx.txIDs[0];
    }
    return undefined;
}

export const cancelListing = async (listingId: string): Promise<string | undefined> => {
    const client = await getArcpayClient();
    if (!client) return undefined;
    
    let tx: TransactionConfirmation | undefined;
    const restore = releaseTopLayer(document, arcpayWindow);
    try {
        tx = await client.cancel(listingId);
    } finally {
        restore();
    }
    
    // Invalidate cache after canceling a listing
    invalidateListingsCache();
    return tx ? tx.txIDs[0] : undefined;
}
