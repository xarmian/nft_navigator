<article class="frame pb-14 pt-5 sm:pt-7 lg:pb-20">
	<h1
		class="max-w-4xl text-[1.875rem] font-normal leading-tight tracking-tight sm:text-4xl lg:text-[2.75rem]"
	>
		Understanding ARC-72 Tokens on Voi
	</h1>
	<p class="mt-4 max-w-[60ch] text-lg sm:text-xl sm:leading-8">
		Various standards for Non-fungible tokens (NFTs) have emerged across different chains. Voi has
		embraced the ARC-72 token standard, a newer NFT standard implemented as smart contracts on AVM
		(Algorand Virtual Machine) blockchain networks.
	</p>

	<div class="max-w-[68ch] [&_h2]:heading [&_h2]:mb-3 [&_h2]:mt-10">
		<h2>What Are ARC-72 Tokens?</h2>
		<p>
			ARC-72 is a specification for NFTs on AVM blockchains, designed to be implemented as smart
			contracts. This is a bit different from ARC-3 NFT Tokens commonly found on Algorand. Embracing
			ARC-72 NFTs allows for richer functionality and greater flexibility, fostering a more
			interoperable and feature-rich NFT ecosystem.
		</p>

		<h2>Key Benefits of ARC-72 Tokens</h2>
		<dl
			class="border-t border-ink [&>div]:border-b [&>div]:border-rule [&>div]:py-4 [&_dt]:font-medium"
		>
			<div>
				<dt>No Opt-In Required:</dt>
				<dd>
					Unlike ASAs, ARC-72 tokens do not require users to opt-in to receive them. This simplifies
					the user experience and reduces the friction in transferring NFTs.
				</dd>
			</div>
			<div>
				<dt>Programmability:</dt>
				<dd>
					Being implemented as smart contracts, ARC-72 tokens offer extensive programmability.
					Developers can create custom methods and extend the functionality of NFTs beyond the basic
					ownership and transfer operations.
				</dd>
			</div>
			<div>
				<dt>Interoperability:</dt>
				<dd>
					ARC-72 aims to standardize the core interfaces for NFTs on Voi, ensuring compatibility
					across different applications and platforms.
				</dd>
			</div>
		</dl>

		<h2>NFT Navigator meets ARC-72</h2>
		<p>
			NFT Navigator takes advantage of the ARC-72 standard to provide a seamless experience for
			users. Each contract represents a collection of NFTs, and the metadata associated with each
			token is stored on-chain. This data is indexed using the publicly available
			<a
				href="https://arc72-idx.nftnavigator.xyz/api-docs"
				target="_blank"
				rel="noopener noreferrer"
				class="font-medium text-magenta underline decoration-1 underline-offset-4 hover:decoration-2"
				>ARC-72 NFT Indexer</a
			>
			and made searchable, allowing users to easily discover and explore NFTs on Voi.
		</p>
	</div>
</article>
