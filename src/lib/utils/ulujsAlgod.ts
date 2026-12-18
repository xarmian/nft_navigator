type BalanceFields = { amount: bigint | number; minBalance: bigint | number };
type AccountRequest = { do(...args: unknown[]): Promise<unknown> };

// The marketplace library reads 'min-balance' and subtracts numeric balances from box costs.
export function withLegacyBalanceFields<T extends BalanceFields>(
	account: T
): T & { amount: number; 'min-balance': number } {
	return Object.assign(account, {
		amount: Number(account.amount),
		'min-balance': Number(account.minBalance)
	});
}

function wrapRequest(request: AccountRequest) {
	return new Proxy(request, {
		get(target, key, receiver) {
			if (key === 'do') {
				return async (...args: unknown[]) =>
					withLegacyBalanceFields((await target.do(...args)) as BalanceFields);
			}
			const value = Reflect.get(target, key);
			if (typeof value !== 'function') return value;
			return (...args: unknown[]) => {
				const result = value.apply(target, args);
				return result === target ? receiver : result;
			};
		}
	});
}

export function ulujsAlgod<C extends { accountInformation(addr: unknown): AccountRequest }>(
	client: C
): C {
	return new Proxy(client, {
		get(target, key) {
			if (key === 'accountInformation') {
				return (addr: unknown) => wrapRequest(target.accountInformation(addr));
			}
			const value = Reflect.get(target, key);
			return typeof value === 'function' ? value.bind(target) : value;
		}
	});
}
