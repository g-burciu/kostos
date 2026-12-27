<script lang="ts">
	import type { ReceiptScanner } from '$lib/receipt/scanner.svelte';

	let { scanner, disabled = false }: { scanner: ReceiptScanner; disabled?: boolean } = $props();

	const hasScan = $derived(scanner.prefill !== null);

	function onPhoto(event: Event & { currentTarget: HTMLInputElement }) {
		const input = event.currentTarget;
		const photo = input.files?.[0];
		// so the same photo can be picked again
		input.value = '';
		if (photo) void scanner.read(photo);
	}
</script>

<label class="scan-btn" class:is-disabled={disabled}>
	<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8a2 2 0 0 1 2-2h2l1.5-2h5L16 6h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" /><circle cx="12" cy="12.5" r="3.5" /></svg>
	<input type="file" accept="image/*" capture="environment" {disabled} aria-label={hasScan ? 'Scan again' : 'Scan receipt'} onclick={() => scanner.prepare()} onchange={onPhoto} />
</label>
<label class="choose" class:is-disabled={disabled}>
	<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="2.5" /><circle cx="8.5" cy="9.5" r="1.5" /><path d="M4 17l5-4.5 3.5 3 3-2.5 4.5 4" /></svg>
	<input type="file" accept="image/*" {disabled} aria-label="Choose a photo" onclick={() => scanner.prepare()} onchange={onPhoto} />
</label>
{#if scanner.error}<p class="scan-error" role="alert">{scanner.error}</p>{/if}

<style>
	/* these sit in the same row as the title, see .title-row in ExpenseForm */
	label {
		position: relative;
		flex: none;
		display: grid;
		place-items: center;
		height: 50px;
		border: 1px solid var(--line);
		border-radius: var(--radius);
		background: var(--bg-2);
		cursor: pointer;
		transition: opacity 0.12s ease;
	}

	.scan-btn {
		width: 58px;
		color: var(--accent);
	}

	.scan-btn svg {
		width: 28px;
		height: 28px;
	}

	.choose {
		width: 42px;
		color: var(--ink-2);
	}

	.choose svg {
		width: 19px;
		height: 19px;
	}

	/* kept in place, so the title doesn't change its width while someone types */
	.is-disabled {
		opacity: 0.4;
	}

	.is-disabled,
	.is-disabled input {
		cursor: default;
	}

	label:has(input:focus-visible) {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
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
		flex: 0 0 100%;
		margin: 0;
		padding: 10px 12px;
		border-radius: 12px;
		background: color-mix(in oklab, var(--owe) 16%, transparent);
		font-size: 13px;
		line-height: 1.5;
	}
</style>
