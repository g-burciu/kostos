<script lang="ts">
	import { page } from '$app/state';
	import ActivityList from '$lib/components/ActivityList.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import ScreenAppBar from '$lib/components/ScreenAppBar.svelte';
	import { scrollPosition } from '$lib/scroll-position';
	import { getCurrentMember } from '$lib/storage';
	import { useRoom } from '$lib/sync/useRoom.svelte';

	const roomId = $derived(page.params.roomId ?? '');
	const room = $derived(useRoom(roomId));
	$effect(() => room.observe());

	const currentMemberId = $derived.by(() => getCurrentMember(roomId));
	const membersById = $derived(room.membersById);
	const events = $derived(room.activity.toReversed());

	export const snapshot = scrollPosition;
</script>

<div class="screen" data-page="activity">
	<ScreenAppBar title="Activity" backHref="/p/{roomId}" />
	<div class="scroll activity-scroll">
		{#if events.length === 0}
			<EmptyState>
				<p>No activity yet. Adding, editing, or settling expenses shows up here.</p>
			</EmptyState>
		{:else}
			<ActivityList {events} {membersById} {currentMemberId} {roomId} />
		{/if}
	</div>
</div>

<style>
	/* global .scroll has no top padding; give the log room under the app bar */
	.activity-scroll {
		padding-top: 16px;
	}
</style>
