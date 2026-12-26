<script lang="ts">
	let { onCancel }: { onCancel: () => void } = $props();
</script>

<div class="cover">
	<div class="card panel">
		<p class="label" role="status">Reading receipt…</p>
		<button type="button" class="btn" onclick={onCancel}>Cancel</button>
	</div>
</div>

<style>
	.cover {
		position: absolute;
		inset: 0;
		z-index: 5;
		display: grid;
		place-items: center;
		background: color-mix(in oklab, var(--bg) 70%, transparent);
	}

	.panel {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 14px;
		padding: 22px 28px;
	}

	.label {
		margin: 0;
		font-weight: 600;
	}
</style>
