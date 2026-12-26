<script lang="ts">
	import FormError from '$lib/components/FormError.svelte';
	import ScreenAppBar from '$lib/components/ScreenAppBar.svelte';
	import { formatAmount } from '$lib/money';
	import type { Field } from '$lib/receipt/extract';
	import { downloadOcr, ocrStatus, removeOcr, type OcrStatus } from '$lib/receipt/offline';
	import { closeOcr, scanReceipt, type Scan } from '$lib/receipt/scan';
	import { onMount } from 'svelte';

	let status = $state<OcrStatus | null>(null);
	let progress = $state<{ done: number; total: number } | null>(null);
	let reading = $state(false);
	let scan = $state<Scan | null>(null);
	let error = $state<string | null>(null);
	/** on the very first visit, the service worker only takes over once the app is reopened */
	let needsReopen = $state(false);

	const saved = $derived(status?.state === 'ready' || status?.state === 'outdated');
	const busy = $derived(reading || progress !== null);

	const megabytes = (bytes: number) => Math.round(bytes / 1e6);
	const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
	const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

	async function refresh() {
		status = await ocrStatus();
		needsReopen = saved && !navigator.serviceWorker.controller;
	}

	onMount(() => {
		refresh().catch((err) => (error = message(err)));
		return () => void closeOcr();
	});

	async function download() {
		error = null;
		progress = { done: 0, total: 0 };
		try {
			// an engine that's still loaded would keep using the old files
			await closeOcr();
			await downloadOcr((done, total) => (progress = { done, total }));
		} catch (err) {
			error = navigator.onLine ? `Download stopped: ${message(err)}` : 'You are offline. Connect to the internet and try again.';
		} finally {
			progress = null;
			await refresh();
		}
	}

	async function remove() {
		error = null;
		scan = null;
		await closeOcr();
		await removeOcr();
		await refresh();
	}

	async function tryPhoto(event: Event & { currentTarget: HTMLInputElement }) {
		const input = event.currentTarget;
		const photo = input.files?.[0];
		input.value = '';
		if (!photo) return;
		error = null;
		scan = null;
		reading = true;
		try {
			scan = await scanReceipt(photo);
		} catch (err) {
			error = `Could not read this photo: ${message(err)}`;
		} finally {
			reading = false;
		}
	}
</script>

<svelte:head>
	<title>Receipt scanning · Kostos</title>
	<meta name="robots" content="noindex" />
</svelte:head>

{#snippet field(name: string, value: Field<string | number>, text: string)}
	<div class="field">
		<dt class="dim">{name}</dt>
		<dd>
			{value.value === null ? 'Not found' : text}
			{#if value.value !== null && !value.certain}<span class="unsure">check this</span>{/if}
		</dd>
	</div>
{/snippet}

<div class="screen" data-page="receipt-scanning">
	<ScreenAppBar title="Receipt scanning" backHref="/settings" />
	<div class="scroll scanning-scroll">
		<section class="card section">
			<div class="eyebrow">On this phone</div>
			{#if progress}
				<p class="text" role="status">Downloading {megabytes(progress.done)} of {megabytes(progress.total)} MB. Keep this page open.</p>
				<progress aria-label="Download" value={progress.done} max={progress.total || 1}></progress>
			{:else if status?.state === 'unsupported'}
				<p class="text">This browser can't save the files that scanning needs.</p>
			{:else if status && saved}
				<p class="text" role="status">
					{#if needsReopen}
						Saved. Close the app and open it once more before you use it offline.
					{:else}
						Ready, also offline. Uses {megabytes(status.bytes)} MB.
					{/if}
				</p>
				{#if status.state === 'outdated'}
					<button type="button" class="btn btn-primary" onclick={download} disabled={busy}>Update scanning files</button>
				{/if}
				<button type="button" class="btn" onclick={remove} disabled={busy}>Remove from this phone</button>
			{:else if status}
				<p class="text">
					Reads the total, date, store and card from a photo of a German or English receipt. Photos are read on this phone and never
					uploaded.
				</p>
				<button type="button" class="btn btn-primary" onclick={download}>
					Download{status.bytes ? ` (${megabytes(status.bytes)} MB)` : ''}
				</button>
			{/if}
		</section>

		{#if saved && !progress}
			<section class="card section">
				<div class="eyebrow">Try it</div>
				<p class="text">See what is read from a receipt. Nothing is saved.</p>
				<label class="btn photo-btn" class:is-busy={busy}>
					{reading ? 'Reading…' : 'Try a photo'}
					<input class="photo-input" type="file" accept="image/*" onchange={tryPhoto} disabled={busy} />
				</label>
				{#if scan}
					{@const { totalCents, date, store, cardDigits } = scan.fields}
					<dl class="fields">
						{@render field('Total', totalCents, formatAmount(totalCents.value ?? 0, '€', 'EUR'))}
						{@render field('Date', date, date.value ?? '')}
						{@render field('Store', store, store.value ?? '')}
						{@render field('Card', cardDigits, `ends in ${cardDigits.value}`)}
					</dl>
					<p class="text dim timing">Read in {seconds(scan.readMs)}, after {seconds(scan.loadMs)} of loading.</p>
					<details class="text">
						<summary>Text on the receipt</summary>
						<pre>{scan.text.join('\n')}</pre>
					</details>
				{/if}
			</section>
		{/if}

		{#if error}<FormError message={error} />{/if}
	</div>
</div>

<style>
	.scanning-scroll,
	.section {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.text {
		margin: 0;
		font-size: 14px;
		line-height: 1.5;
	}

	progress {
		width: 100%;
		accent-color: var(--accent);
	}

	.photo-btn {
		position: relative;
	}

	.photo-btn.is-busy {
		opacity: 0.6;
	}

	.photo-btn:focus-within {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}

	.photo-input {
		position: absolute;
		inset: 0;
		width: 100%;
		opacity: 0;
		cursor: pointer;
	}

	.fields {
		margin: 0;
	}

	.field {
		display: flex;
		justify-content: space-between;
		gap: 16px;
		padding: 8px 0;
		border-bottom: 1px solid var(--line);
		font-size: 14px;
	}

	.field dd {
		margin: 0;
		text-align: right;
		overflow-wrap: anywhere;
	}

	.unsure {
		margin-left: 6px;
		color: var(--owe);
		font-size: 12px;
	}

	pre {
		margin: 8px 0 0;
		font-family: var(--font-mono);
		font-size: 12px;
		white-space: pre-wrap;
	}
</style>
