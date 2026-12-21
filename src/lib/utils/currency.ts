import type { Currency } from '$lib/data/types';
import { algodClient, algodIndexer } from './algod';
import { arc200 as Contract } from "ulujs";
import { currencies } from '../../stores/collection';
import { get } from 'svelte/store';
import { WVOI2_CONTRACT_ID } from '../data/constants';

export const getWalletBalance = async (address: string, assetId: number): Promise<number> => {
    try {
        if (assetId == 0) throw new Error('Native Token');
        const ctc = new Contract(assetId, algodClient, algodIndexer);
        const balance = await ctc.arc200_balanceOf(address);
        return (balance.success) ? Number(balance.returnValue) : 0;
    }
    catch (err) {
        try {
            const accountInfo = await algodClient.accountInformation(address).do();
            if (assetId === 0) return Number(accountInfo.amount);
            const assetHolding = accountInfo.assets?.find((asset) => asset.assetId === BigInt(assetId));
            return Number(assetHolding?.amount ?? 0);
        }
        catch (err) {
            return 0;
        }
    } 
}

// get currency from store if available, otherwise pull from blockchain
export const getCurrency = async (assetId: number, forMarket: boolean = false): Promise<Currency | null> => {
    switch (assetId) {
        case 0:
        case WVOI2_CONTRACT_ID:
            if (assetId === WVOI2_CONTRACT_ID && forMarket) break;
            return {
                assetId: 0,
                name: 'Voi',
                unitName: 'VOI',
                symbol: 'VOI',
                total: 10000000000,
                decimals: 6,
            };
        case 6779767:
            return {
                assetId: 6779767,
                name: 'Voi Incentive Asset',
                unitName: 'VIA',
                symbol: 'VIA',
                total: 10000000000,
                decimals: 6,
            };
    }

    const cstore = get(currencies).find((c: Currency) => c.assetId === assetId);
    if (cstore) {
        return cstore;
    } 
    else {
        try {
            const ctc = new Contract(assetId, algodClient, algodIndexer);
            const decimals = await ctc.arc200_decimals();
            const name = await ctc.arc200_name();
            const symbol = await ctc.arc200_symbol();
            const total = await ctc.arc200_totalSupply();
            // Without these a price would be shown wrong, and the answer is kept.
            if (!decimals.success || !symbol.success) throw new Error('The currency could not be read.');

            const currency = {
                assetId: assetId,
                name: (name.success) ? name.returnValue : '',
                unitName: (symbol.success) ? symbol.returnValue : '',
                symbol: (symbol.success) ? symbol.returnValue : '',
                decimals: (decimals.success) ? Number(decimals.returnValue) : 0,
                total: (total.success) ? Number(total.returnValue) : 0,
            };

            currencies.set([...get(currencies), currency]);
            return currency;
        }
        catch (err) {
            try {
                const assetInfo = await algodClient.getAssetByID(assetId).do();
                const { params } = assetInfo;
                if (!params) return null;
                const currency = {
                    assetId: Number(assetInfo.index),
                    name: params.name ?? '',
                    unitName: params.unitName ?? '',
                    symbol: params.unitName ?? '',
                    total: Number(params.total),
                    decimals: params.decimals,
                };
                currencies.set([...get(currencies), currency]);
                return currency;
            } catch (err) {
                return null;
            }
        }
    }
}

