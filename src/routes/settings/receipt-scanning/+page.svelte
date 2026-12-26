<script lang="ts">
	import FormError from '$lib/components/FormError.svelte';
	import ScreenAppBar from '$lib/components/ScreenAppBar.svelte';
	import { downloadOcr, ocrStatus, removeOcr, type OcrStatus } from '$lib/receipt/offline';
	import { onMount } from 'svelte';

	let status = $state<OcrStatus | null>(null);
	let progress = $state<{ done: number; total: number } | null>(null);
	let error = $state<string | null>(null);
	/** on the very first visit, the service worker only takes over once the app is reopened */
	let needsReopen = $state(false);

	const saved = $derived(status?.state === 'ready' || status?.state === 'outdated');

	const megabytes = (bytes: number) => Math.round(bytes / 1e6);
	const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

	async function refresh() {
		status = await ocrStatus();
		needsReopen = saved && !navigator.serviceWorker.controller;
	}

	onMount(() => {
		refresh().catch((err) => (error = message(err)));
	});

	async function download() {
		error = null;
		progress = { done: 0, total: 0 };
		try {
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
		await removeOcr();
		await refresh();
	}
</script>

<svelte:head>
	<title>Receipt scanning · Kostos</title>
	<meta name="robots" content="noindex" />
</svelte:head>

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
						Ready, also offline. Uses {megabytes(status.bytes)} MB. Tap “Scan receipt” when you add an expense.
					{/if}
				</p>
				{#if status.state === 'outdated'}
					<button type="button" class="btn btn-primary" onclick={download}>Update scanning files</button>
				{/if}
				<button type="button" class="btn" onclick={remove}>Remove from this phone</button>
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
</style>
