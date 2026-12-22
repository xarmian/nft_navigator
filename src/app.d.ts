// See https://kit.svelte.dev/docs/types#app
// for information about these interfaces
declare global {
	namespace App {
		interface Locals {
			ipAddress: string;
		}
		interface PageState {
			/** How many pieces a long list had open, so going back finds the same place. */
			shown?: number
		}
		// interface Error {}
		// interface Platform {}
	}
}

export {};
