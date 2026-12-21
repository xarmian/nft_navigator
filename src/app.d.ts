// See https://kit.svelte.dev/docs/types#app
// for information about these interfaces
declare global {
	namespace App {
		interface Locals {
			//supabase: SupabaseClient
			//safeGetSession(): Promise<{ session: Session | null; user: User | null }>
			ipAddress: string;
		}
		interface PageData {
			session: Session | null
			user: User | null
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
