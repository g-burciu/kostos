<script lang="ts">
	import { onMount } from 'svelte';
	import BottomSheet from './BottomSheet.svelte';
	import FormError from './FormError.svelte';
	import { megabytes, ocrDownload } from '$lib/receipt/ocr-download.svelte';
	import { ocrStatus } from '$lib/receipt/offline';

	type Props = {
		/** which of the two photo buttons was tapped */
		source: 'camera' | 'gallery';
		/** false once something is typed, because a scan would replace it */
		canScan: boolean;
		onPrepare: () => void;
		onPhoto: (photo: Blob) => void;
		onclose: () => void;
	};

	let { source, canScan, onPrepare, onPhoto, onclose }: Props = $props();

	let bytes = $state(0);
	const progress = $derived(ocrDownload.progress);

	onMount(async () => {
		// a message from an earlier try would be confusing before this one
		if (!ocrDownload.progress) ocrDownload.error = null;
		bytes = (await ocrStatus().catch(() => null))?.bytes ?? 0;
	});

	function onPicked(event: Event & { currentTarget: HTMLInputElement }) {
		const photo = event.currentTarget.files?.[0];
		if (photo) onPhoto(photo);
	}
</script>

<BottomSheet title={ocrDownload.isSaved && !progress ? 'Ready to scan' : 'Scan receipts'} {onclose}>
	{#if progress}
		<p class="text" role="status">
			Downloading {megabytes(progress.done)} of {megabytes(progress.total)} MB. You can fill in the form meanwhile, but keep the app open.
		</p>
		<progress aria-label="Download" value={progress.done} max={progress.total || 1}></progress>
		<button type="button" class="btn" onclick={onclose}>Continue without scanning</button>
	{:else if ocrDownload.isSaved && canScan}
		<p class="text" role="status">Place the whole receipt in the photo. You check everything before it's saved.</p>
		<!-- browsers only open the camera right after a tap, so it can't open by itself after the download -->
		<label class="btn btn-primary photo">
			{source === 'camera' ? 'Take a photo' : 'Choose a photo'}
			<input type="file" accept="image/*" capture={source === 'camera' ? 'environment' : undefined} onclick={onPrepare} onchange={onPicked} />
		</label>
		<button type="button" class="btn" onclick={onclose}>Not now</button>
	{:else if ocrDownload.isSaved}
		<p class="text" role="status">You've already started filling in this expense. Use the camera for your next one.</p>
		<button type="button" class="btn btn-primary" onclick={onclose}>OK</button>
	{:else}
		<p class="text">
			Take a photo of a receipt, and the amount, date, store and payer are filled in. Photos are read on this phone and never uploaded.
		</p>
		<p class="text dim">This needs a one-time download{bytes ? ` of ${megabytes(bytes)} MB` : ''}. Wi-Fi is recommended.</p>
		{#if ocrDownload.error}<FormError message={ocrDownload.error} />{/if}
		<button type="button" class="btn btn-primary" onclick={() => ocrDownload.start()}>{ocrDownload.error ? 'Try again' : 'Download'}</button>
		<button type="button" class="btn" onclick={onclose}>Not now</button>
	{/if}
</BottomSheet>

<style>
	.text {
		margin: 12px 0 0;
		font-size: 14px;
		line-height: 1.5;
	}

	progress {
		width: 100%;
		margin-top: 14px;
		accent-color: var(--accent);
	}

	.btn {
		margin-top: 8px;
	}

	.text + .btn,
	progress + .btn {
		margin-top: 16px;
	}

	.photo {
		position: relative;
	}

	.photo:has(input:focus-visible) {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}

	.photo input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		opacity: 0;
		cursor: pointer;
	}
</style>
