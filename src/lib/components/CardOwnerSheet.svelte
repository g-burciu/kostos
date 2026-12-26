<script lang="ts">
	import Avatar from './Avatar.svelte';
	import BottomSheet from './BottomSheet.svelte';
	import type { Member } from '$lib/types';

	type Props = {
		digits: string;
		members: Member[];
		currentMemberId: string | null;
		note: string;
		closeLabel: string;
		onPick: (memberId: string) => void;
		onRemove?: () => void;
		onclose: () => void;
	};

	let { digits, members, currentMemberId, note, closeLabel, onPick, onRemove, onclose }: Props = $props();
</script>

<BottomSheet title="Whose card ends in {digits}?" {onclose}>
	<div class="owners">
		{#each members as member (member.id)}
			<button type="button" class="owner" onclick={() => onPick(member.id)}>
				<Avatar {member} size="md" />
				<span>{member.name}{member.id === currentMemberId ? ' (you)' : ''}</span>
			</button>
		{/each}
	</div>
	<p class="dim note">{note}</p>
	<div class="actions">
		{#if onRemove}<button type="button" class="btn btn-danger" onclick={onRemove}>Remove card</button>{/if}
		<button type="button" class="btn" onclick={onclose}>{closeLabel}</button>
	</div>
</BottomSheet>

<style>
	.owners {
		margin-top: 14px;
		border: 1px solid var(--line);
		border-radius: 14px;
		overflow: hidden;
	}

	.owner {
		display: flex;
		align-items: center;
		gap: 12px;
		width: 100%;
		padding: 12px 14px;
		border: 0;
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-weight: 600;
		text-align: left;
		cursor: pointer;
	}

	.owner + .owner {
		border-top: 1px solid var(--line);
	}

	.owner:active {
		background: color-mix(in oklab, var(--ink) 6%, transparent);
	}

	.owner:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: -2px;
	}

	.note {
		margin: 12px 0;
		font-size: 13px;
		line-height: 1.5;
	}

	.actions {
		display: grid;
		gap: 8px;
	}
</style>
