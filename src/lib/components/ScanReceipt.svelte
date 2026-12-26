<script lang="ts">
	import type { ReceiptScanner } from '$lib/receipt/scanner.svelte';

	let { scanner }: { scanner: ReceiptScanner } = $props();

	const hasScan = $derived(scanner.prefill !== null);

	function onPhoto(event: Event & { currentTarget: HTMLInputElement }) {
		const input = event.currentTarget;
		const photo = input.files?.[0];
		// so the same photo can be picked again
		input.value = '';
		if (photo) void scanner.read(photo);
	}
</script>

<div class="scan">
	<label class="btn scan-btn" class:is-small={hasScan}>
		<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8a2 2 0 0 1 2-2h2l1.5-2h5L16 6h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" /><circle cx="12" cy="12.5" r="3.5" /></svg>
		{hasScan ? 'Scan again' : 'Scan receipt'}
		<input type="file" accept="image/*" capture="environment" onclick={() => scanner.prepare()} onchange={onPhoto} />
	</label>
	<label class="choose">
		Choose a photo
		<input type="file" accept="image/*" onclick={() => scanner.prepare()} onchange={onPhoto} />
	</label>
	{#if scanner.error}<p class="scan-error" role="alert">{scanner.error}</p>{/if}
</div>

<style>
	.scan {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 2px;
		padding: 4px 0 8px;
	}

	label {
		position: relative;
		cursor: pointer;
	}

	.scan-btn {
		width: 100%;
	}

	.scan-btn.is-small {
		width: auto;
		padding: 8px 14px;
		font-size: 13px;
	}

	.choose {
		padding: 10px 14px;
		color: var(--ink-2);
		font-size: 13px;
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	label:has(input:focus-visible) {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
		border-radius: 999px;
	}

	input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		opacity: 0;
		cursor: pointer;
	}

	.scan-error {
		margin: 4px 0 0;
		padding: 10px 12px;
		border-radius: 12px;
		background: color-mix(in oklab, var(--owe) 16%, transparent);
		font-size: 13px;
		line-height: 1.5;
	}
</style>
