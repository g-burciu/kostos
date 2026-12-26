<script lang="ts">
	import { page } from '$app/state';
	import BottomSheet from '$lib/components/BottomSheet.svelte';
	import CardOwnerSheet from '$lib/components/CardOwnerSheet.svelte';
	import ScreenAppBar from '$lib/components/ScreenAppBar.svelte';
	import SettingsGroup from '$lib/components/SettingsGroup.svelte';
	import SettingsRow from '$lib/components/SettingsRow.svelte';
	import TabBar from '$lib/components/TabBar.svelte';
	import { getCurrentMember } from '$lib/storage';
	import { addCard, removeCard, type ReceiptCard } from '$lib/sync/receipt-memory';
	import { useRoom } from '$lib/sync/useRoom.svelte';

	const roomId = $derived(page.params.roomId ?? '');
	const room = $derived(useRoom(roomId));
	$effect(() => room.observe());

	const cards = $derived(room.cards.filter((c) => room.membersById.has(c.memberId)));

	let isAdding = $state(false);
	let newDigits = $state('');
	/** a card being changed, or a new one that has no owner yet */
	let open = $state<{ digits: string; memberId: string | null } | null>(null);

	function chooseOwner(event: Event) {
		event.preventDefault();
		if (!/^\d{4}$/.test(newDigits)) return;
		open = { digits: newDigits, memberId: null };
		isAdding = false;
		newDigits = '';
	}

	function setOwner(memberId: string) {
		if (!open) return;
		const { digits, memberId: previous } = open;
		room.handle.doc.transact(() => {
			if (previous !== null && previous !== memberId) removeCard(room.handle, { digits, memberId: previous });
			addCard(room.handle, { digits, memberId });
		});
		open = null;
	}

	function remove(card: ReceiptCard) {
		removeCard(room.handle, card);
		open = null;
	}
</script>

<svelte:head>
	<title>Cards · {room.project?.name ?? 'Kostos'}</title>
</svelte:head>

<div class="screen" data-page="cards">
	<ScreenAppBar title="Cards" backHref="/p/{roomId}/settings" />

	<div class="scroll">
		<SettingsGroup
			footnote="A scanned receipt shows the last digits of the card, which tells who paid. Phone payments often show other digits than the card itself. Everyone in the group sees this list."
		>
			{#each cards as card (`${card.digits}:${card.memberId}`)}
				<SettingsRow title="•••• {card.digits}" value={room.membersById.get(card.memberId)?.name} onopen={() => (open = card)}>
					{#snippet icon()}<rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20" />{/snippet}
				</SettingsRow>
			{/each}
			<SettingsRow title="Add card" onopen={() => (isAdding = true)}>
				{#snippet icon()}<path d="M12 5v14M5 12h14" />{/snippet}
			</SettingsRow>
		</SettingsGroup>
	</div>

	{#if isAdding}
		<BottomSheet title="Add card" onclose={() => (isAdding = false)}>
			<form onsubmit={chooseOwner}>
				<label class="digits-label" for="card-digits">Last 4 digits on the receipt</label>
				<input id="card-digits" class="input" bind:value={newDigits} inputmode="numeric" maxlength="4" autocomplete="off" />
				<button type="submit" class="btn btn-primary btn-block next" disabled={!/^\d{4}$/.test(newDigits)}>Next</button>
			</form>
		</BottomSheet>
	{/if}

	{#if open}
		{@const { digits, memberId } = open}
		<CardOwnerSheet
			{digits}
			members={room.members}
			currentMemberId={getCurrentMember(roomId)}
			note="Only these digits are saved, never the full number."
			closeLabel="Cancel"
			onPick={setOwner}
			onRemove={memberId === null ? undefined : () => remove({ digits, memberId })}
			onclose={() => (open = null)}
		/>
	{/if}

	<TabBar {roomId} active="group" />
</div>

<style>
	.digits-label {
		display: block;
		margin-bottom: 8px;
		font-size: 13px;
		color: var(--ink-2);
	}

	.next {
		margin-top: 14px;
	}
</style>
